// Every fee as the page shows it, with the words and amounts it is found by. A schedule prints the
// processing or service charge of a fee as a row of its own. Here it stands with the fee.
import { findFee, partnerOf, sameFee, type Amount } from '../../../shared/costs.ts';
import { formatMoney } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import { everydayWords } from '../../lib/everyday-words.ts';
import { feePlace, printedBeside, toWords, writeRate } from '../../lib/fees.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import type { Payer } from './matching.ts';

type FeeTable = RecordOf<'fees'>;
type FeeRow = FeeTable['rows'][number];

interface Price {
  /** Where a link leads that names this row of the schedule. */
  place: string;
  amount: Amount | undefined;
  /** "for each 2,500 litres", when the amount is a rate. */
  rate?: string;
  /** What the schedule prints beside the amount, when it says more. */
  printed?: string;
}

export interface Fee extends Price {
  item: string;
  /** The processing or service charge that is paid with it: "processing fee". */
  charge?: Price & { what: string };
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
  payers: readonly Payer[];
  others: readonly string[];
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

/** Every fee, in the order of the page: by authority, then as the schedules have them. */
export const feesOf = oncePer((site: Site): readonly Listed[] => {
  const payers = payersOf(site);
  const names = new Map(
    site.routes.map(({ id, name, aliases }): [string, Payer] => [
      `business/${id}`,
      { name, others: [...aliases, ...(everydayWords[`business/${id}`] ?? [])] },
    ]),
  );
  const order = authoritiesOf(site);
  return [...site.fees]
    .sort(
      (a, b) =>
        order.indexOf(a.authority) - order.indexOf(b.authority) || b.rows.length - a.rows.length,
    )
    .flatMap((schedule) =>
      schedule.rows.flatMap((row) => {
        const charge = chargeOf(schedule, row, site);
        if (charge === 'is-one') return [];
        const rows = [row, ...(charge ? [charge] : [])];
        const businesses = new Map(
          rows
            .flatMap(({ id }) => payers.get(feePlace({ table: schedule.id, row: id })) ?? [])
            .map((business) => [business.to, business]),
        );
        const fee = toFee(site, schedule, row, charge, [...businesses.values()]);
        const texts = rows.flatMap(({ item, group, printed, locator, per = '', amount }) => [
          ...[item, group, printed, locator, per],
          amount === null ? '' : String(amount),
        ]);
        return {
          schedule,
          group: row.group,
          fee,
          words: new Set(
            toWords([...texts, ...fee.notes, schedule.title, schedule.authority].join(' ')),
          ),
          payers: fee.businesses.flatMap(({ to }) => names.get(to) ?? []),
          others: everydayWords[`fees/${schedule.id}`] ?? [],
        };
      }),
    );
});

/** The charge that is paid with a row, or the news that the row is such a charge itself. */
function chargeOf(
  { id: table, rows }: FeeTable,
  { id: row }: FeeRow,
  { fees }: Site,
): FeeRow | 'is-one' | undefined {
  const partner = partnerOf({ table, row }, fees);
  // The id of the charge is the longer one of the two.
  if (partner && partner.row.length < row.length) return 'is-one';
  return rows.find(({ id }) => id === partner?.row);
}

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
  charge: FeeRow | undefined,
  businesses: Fee['businesses'],
): Fee {
  const { item, locator, note, everyYear, again } = row;
  const what = charge && (/, ([^,]+)$/.exec(charge.item)?.[1] ?? 'charge');
  const isTold = (words: string) => note?.includes(words) ?? false;
  return {
    ...toPrice(schedule, row),
    item,
    locator,
    ...(charge ? { charge: { ...toPrice(schedule, charge), what: what ?? '' } } : {}),
    notes: [
      ...(note ? [note] : []),
      ...(charge?.note && !isTold(charge.note) ? [charge.note] : []),
      ...(charge ? sumOf(row, charge, what ?? '') : []),
      ...(everyYear === 'same-fee' && !isTold('every year') ? ['Comes back every year.'] : []),
      ...(typeof everyYear === 'object'
        ? [`Later years have a fee of their own: ${findFee(fees, everyYear)?.item}.`]
        : []),
      ...(again ? [again] : []),
      // Mostly in the same words as the fee.
      ...(charge?.again && !again?.includes(charge.again) ? [charge.again] : []),
    ],
    businesses,
  };
}

function toPrice({ id: table }: FeeTable, row: FeeRow): Price {
  const { id, amount, currency, per } = row;
  const printed = printedBeside(row);
  return {
    place: feePlace({ table, row: id }),
    amount: amount === null ? undefined : { currency, low: amount, high: amount },
    ...(per ? { rate: writeRate(per) } : {}),
    ...(printed ? { printed } : {}),
  };
}

/** What both come to. A rate can only be added once the reader knows how much there is of it. */
function sumOf(row: FeeRow, charge: FeeRow, what: string): string[] {
  const isRate = ({ per }: FeeRow) => per !== undefined && writeRate(per) !== writeRate('year');
  if (row.per !== charge.per || isRate(row) || row.currency !== charge.currency) return [];
  if (row.amount === null || charge.amount === null) return [];
  const sum = formatMoney(row.amount + charge.amount, row.currency);
  return [`With the ${what} it comes to ${sum}${row.per ? ' a year' : ''}.`];
}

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
