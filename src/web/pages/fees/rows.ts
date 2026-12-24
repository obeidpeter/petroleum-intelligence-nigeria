// Every row of the fee tables as the page shows it, with the words and amounts it is found by.
import {
  addUp,
  costAmount,
  findFee,
  partnerOf,
  sameFee,
  type Amount,
  type FeeName,
} from '../../../shared/costs.ts';
import { formatMoneyRange } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import { upperFirst } from '../../../shared/words.ts';
import { feePlace } from '../../lib/fees.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { toWords } from './matching.ts';

type FeeTable = RecordOf<'fees'>;
type FeeRow = FeeTable['rows'][number];

export interface Fee {
  /** The id of the row on the page. */
  place: string;
  item: string;
  amount: Amount | undefined;
  /** The words of the schedule, when they say more than the amount. */
  printed?: string;
  /** Where it stands in the document, as the record writes it. */
  locator: string;
  /** What to know about it, a sentence each. */
  notes: readonly string[];
  /** The businesses on this site that pay it. */
  businesses: readonly { to: string; label: string }[];
}

export interface FeeGroup {
  title: string;
  fees: readonly Fee[];
}

export interface Schedule {
  id: string;
  title: string;
  /** The short name of the authority: "NMDPRA". */
  authority: string;
  source: string;
  /** The day from which it applies. Undefined when no document confirms one. */
  since: string | undefined;
  retrievedOn: string;
  groups: readonly FeeGroup[];
}

/** A row with everything that it can be found by. */
interface Listed {
  schedule: FeeTable;
  group: string;
  fee: Fee;
  words: ReadonlySet<string>;
  payers: readonly string[];
}

/** "NMDPRA" for "Nigerian Midstream and ... Regulatory Authority (NMDPRA)". */
export const shortName = (authority: string): string =>
  /\(([^()]+)\)$/.exec(authority)?.[1] ?? authority;

/** The authorities, the one with the most fees on this site first. */
export const authoritiesOf = oncePer((site: Site): readonly string[] => {
  const counts = new Map<string, number>();
  for (const { authority, rows } of site.fees)
    counts.set(authority, (counts.get(authority) ?? 0) + rows.length);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([authority]) => authority);
});

/** Every row, in the order of the page: by authority, then as the schedules have them. */
export const feesOf = oncePer((site: Site): readonly Listed[] => {
  const payers = payersOf(site);
  const order = authoritiesOf(site);
  return [...site.fees]
    .sort(
      (a, b) =>
        order.indexOf(a.authority) - order.indexOf(b.authority) || b.rows.length - a.rows.length,
    )
    .flatMap((schedule) =>
      schedule.rows.map((row) => {
        const place = feePlace({ table: schedule.id, row: row.id });
        const fee = toFee(site, schedule, row, payers.get(place) ?? []);
        const { item, group, printed, locator, per = '' } = row;
        const texts = [item, group, printed, locator, per, schedule.title, schedule.authority];
        return {
          schedule,
          group,
          fee,
          words: new Set(
            toWords(
              [...texts, ...fee.notes, row.amount === null ? '' : String(row.amount)].join(' '),
            ),
          ),
          payers: fee.businesses.map(({ label }) => label),
        };
      }),
    );
});

/** The same rows by their schedule and its parts. */
export function toSchedules(fees: readonly Listed[]): Schedule[] {
  const schedules = new Map<FeeTable, Map<string, Fee[]>>();
  for (const { schedule, group, fee } of fees) {
    const groups = schedules.get(schedule) ?? new Map<string, Fee[]>();
    schedules.set(schedule, groups.set(group, [...(groups.get(group) ?? []), fee]));
  }
  return [...schedules].map(
    ([{ id, title, authority, source, effectiveOn, retrievedOn }, groups]) => ({
      id,
      title,
      authority: shortName(authority),
      source,
      since: effectiveOn,
      retrievedOn,
      groups: [...groups].map(([name, own]) => ({ title: name, fees: own })),
    }),
  );
}

function toFee(
  { fees }: Site,
  schedule: FeeTable,
  row: FeeRow,
  businesses: Fee['businesses'],
): Fee {
  const { id, item, printed, locator, note, everyYear, again } = row;
  const name = { table: schedule.id, row: id };
  const together = togetherWith(name, fees);
  return {
    place: feePlace(name),
    item,
    amount: amountOf(name, fees),
    ...(saysMore(printed) ? { printed } : {}),
    locator,
    notes: [
      ...(note ? [note] : []),
      ...(together ? [together] : []),
      ...(everyYear === 'same-fee' && !note?.includes('every year')
        ? ['Comes back every year.']
        : []),
      ...(typeof everyYear === 'object'
        ? [`Later years have a fee of their own: ${findFee(fees, everyYear)?.item}.`]
        : []),
      ...(again ? [again] : []),
    ],
    businesses,
  };
}

const amountOf = (fee: FeeName, fees: Site['fees']) =>
  costAmount({ id: fee.row, label: fee.row, basis: 'statutory', fee }, fees);

/** "NGN 250,000" is only the amount. "NGN 10,000 per tank" says what it is for as well. */
const saysMore = (printed: string) => !/^(NGN|USD|₦|N)?\s*\d[\d,.]*$/.test(printed);

/** What a fee comes to with the processing or service charge that is paid with it. */
function togetherWith(fee: FeeName, fees: Site['fees']): string | undefined {
  const charge = partnerOf(fee, fees);
  // Each pair is told once, beside the fee. The id of the charge is the longer one.
  if (!charge || charge.row.length < fee.row.length) return undefined;
  const [own, other] = [fee, charge].map((name) => findFee(fees, name));
  if (!own || !other) return undefined;
  const what = /, ([^,]+)$/.exec(other.item)?.[1] ?? 'charge';
  const amounts = [fee, charge].map((name) => amountOf(name, fees));
  const [sum, ...more] = addUp(amounts.flatMap((amount) => (amount ? { amount } : [])));
  // A rate can only be added once the reader knows how much there is of it.
  const isSum = sum && !more.length && [own, other].every(({ per }) => per === undefined);
  return isSum
    ? `With the ${what} it comes to ${formatMoneyRange(sum)}.`
    : `${upperFirst(startsWithVowel(what) ? 'an' : 'a')} ${what} is paid with it.`;
}

const startsWithVowel = (word: string) => /^[aeiou]/i.test(word);

/**
 * The businesses that pay each row, by its place on the page: at the start, or in each later year
 * in the place of another one.
 */
function payersOf(site: Site): ReadonlyMap<string, { to: string; label: string }[]> {
  const payers = new Map<string, { to: string; label: string }[]>();
  for (const { id, name, costs } of site.routes) {
    const paid = costs.flatMap(({ fee }) => {
      const { everyYear } = (fee && findFee(site.fees, fee)) ?? {};
      return [fee ?? [], typeof everyYear === 'object' ? everyYear : []].flat();
    });
    const once = paid.filter((fee, at) => paid.findIndex((other) => sameFee(other, fee)) === at);
    for (const fee of once) {
      const place = feePlace(fee);
      payers.set(place, [...(payers.get(place) ?? []), { to: `business/${id}`, label: name }]);
    }
  }
  return payers;
}
