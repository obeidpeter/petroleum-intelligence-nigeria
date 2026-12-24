// Every amount that the business routes know, as lines that a question can pick from: rows of an
// official schedule, planning allowances, and costs that need a quote.
import { byId } from '../../shared/by-id.ts';
import { formatMoney } from '../../shared/format.ts';
import { findFee, sameFee, type FeeName } from '../../shared/costs.ts';
import { oncePer } from '../../shared/once.ts';
import type { Entity, SiteData } from '../../shared/types.ts';
import { conceptsIn, type Route } from './business.ts';

type Cost = Route['costs'][number];

export interface Fee {
  name: FeeName;
  row: Entity.FeeRow;
  table: Entity.FeeTable;
  /** The processing fee or service charge that comes on top. */
  extra?: Entity.FeeRow;
}

export interface Line {
  route: Route;
  label: string;
  concepts: ReadonlySet<string>;
  /** Who charges it, as in "Corporate Affairs Commission (CAC)". Empty for other costs. */
  authority: string;
  fee?: Fee;
  cost?: Cost;
  permit?: Route['permits'][number];
}

/** A line with an official fee. */
export type Charged = Line & { fee: Fee };

/** What the rows of these tables are about, where their own words do not say it. */
const subjects: Record<string, string> = {
  'cac-fees-2025': 'company registration',
  'nuprc-service-permits': 'oil gas industry service permit ogisp upstream category',
  'nmdpra-service-permits': 'oil gas industry service permit mdogisp midstream downstream category',
  'ndpc-registration-2024': 'data protection commission registration',
};

/** The end of a label that only says which part of a fee it is. */
const partOfFee =
  /(?:,|:) (?:(?:application|processing) )?fee$|: service charge$|(?:: |, )example of .*$| for two storage tanks$/;

const extraOf = (table: Entity.FeeTable, { id }: Entity.FeeRow) =>
  table.rows.find(
    (row) =>
      row.id === (/-fee$/.test(id) ? id.replace(/-fee$/, '-service-charge') : `${id}-processing`),
  );
const isExtra = ({ row }: FeeName) => /-(?:processing|service-charge)$/.test(row);

export const linesOf = oncePer((data: SiteData): readonly Line[] =>
  data.routes.flatMap((route) => {
    const feeOf = (name: FeeName): Fee | undefined => {
      const table = byId(data.fees, name.table);
      const row = findFee(data.fees, name);
      if (!table || !row) return undefined;
      const extra = extraOf(table, row);
      return { name, row, table, ...(extra ? { extra } : {}) };
    };
    const feesOf = ({ fee, fees = [] }: Route['permits'][number]) => (fee ? [fee] : fees);
    const permitFor = (name: FeeName) =>
      route.permits.find((permit) => feesOf(permit).some((fee) => sameFee(fee, name)));

    const make = (label: string, name?: FeeName, cost?: Cost): Line => {
      const fee = name && feeOf(name);
      const permit = name && permitFor(name);
      return {
        route,
        label: label.replace(partOfFee, ''),
        concepts: conceptsIn(
          [
            label,
            cost?.basis === 'quote' ? cost.id.replaceAll('-', ' ') : '',
            // "Per litre or barrel equivalent" is how it is counted, and no fee for a barrel.
            fee?.row.item.replace(/, per .*/, ''),
            fee && subjects[fee.table.id],
            permit && feesOf(permit).length < 5 ? permit.title : '',
            cost?.basis === 'quote' ? cost.note : '',
          ].join(' '),
        ),
        authority: fee?.table.authority ?? '',
        ...(fee ? { fee } : {}),
        ...(cost ? { cost } : {}),
        ...(permit ? { permit } : {}),
      };
    };
    const costs = route.costs
      .filter(({ fee }) => !fee || !isExtra(fee))
      .map((cost) => make(cost.label, cost.fee, cost));
    const own = new Set(route.costs.flatMap(({ fee }) => (fee ? `${fee.table}/${fee.row}` : [])));
    return [
      ...costs,
      ...route.permits.flatMap((permit) =>
        feesOf(permit)
          .filter(({ table, row }) => !own.has(`${table}/${row}`))
          .map((name) => {
            const item = findFee(data.fees, name)?.item ?? '';
            const several = feesOf(permit).length > 1;
            return make(several ? `${permit.title}: ${item}` : permit.title, name);
          }),
      ),
    ];
  }),
);

const band = /plant of ([\d.]+) to (\d+) tonnes/;

/**
 * The same row can stand in several routes, and the first one speaks for all. In one route it can
 * stand for two sizes that pay the same, which then are one: "plant of 10.1 to 300 tonnes".
 */
export function distinct<L extends Line>(lines: readonly L[]): L[] {
  const byRow = new Map<string, L>();
  for (const line of lines) {
    const key = line.fee ? `${line.fee.name.table}/${line.fee.name.row}` : line.label;
    const known = byRow.get(key);
    const [, from] = band.exec(known?.label ?? '') ?? [];
    const [, , to] = band.exec(line.label) ?? [];
    if (!known) byRow.set(key, line);
    else if (known.route === line.route && from && to)
      byRow.set(key, {
        ...known,
        label: known.label.replace(band, `plant of ${from} to ${to} tonnes`),
      });
  }
  return [...byRow.values()];
}

// ---------- In words ----------

const amountOf = ({ amount, currency }: Fee['row']) => formatMoney(amount ?? 0, currency);
/** " a year", " per tank", " for each additional 20,000 litres or part of it". */
export function perText(per: string | undefined): string {
  if (!per) return '';
  if (/^(annum|year)$/.test(per)) return ' a year';
  const text = per
    .replace('N1,000,000 or part thereof', '₦1,000,000 of share capital, or part of it')
    .replace('thereof', 'of it');
  return /^additional/.test(per) ? ` for each ${text}` : ` per ${text}`;
}
export const isFree = ({ fee }: Charged) => fee.row.amount === 0;

export const extraName = ({ extra }: Pick<Fee, 'extra'>): string =>
  /-service-charge$/.test(extra?.id ?? '') ? 'service charge' : 'processing fee';

/** "₦25,000 and a service charge of ₦2,500, together ₦27,500". */
export function sayFee({ row, extra }: Fee): string {
  if (row.amount === 0) return 'no fee';
  const own = `${amountOf(row)}${perText(row.per)}`;
  if (!extra) return own;
  if (stepNote.test(extra.note ?? ''))
    return `${own} and a processing fee of ${amountOf(extra)} or more`;
  const sum = sumOf({ row, extra });
  return `${own} and a ${extraName({ extra })} of ${amountOf(extra)}${sum ? `, together ${formatMoney(sum, row.currency)}${row.per ? ' a year' : ''}` : ''}`;
}

/** The same for a line with several fees: "₦27,500 with the service charge". */
export function sayShort(fee: Fee): string {
  const sum = sumOf(fee);
  if (!sum || !fee.extra) return sayFee(fee);
  return `${formatMoney(sum, fee.row.currency)}${perText(fee.row.per)} with the ${extraName(fee)}`;
}

/** "The amount is for a plant up to 100MT. Above that, add NGN 5,000 a year for each further 10MT". */
const stepNote = /up to (\d+)MT\. Above that, add NGN ([\d,]+) .*further (\d+)MT/;

/** What such a fee comes to for a plant of this size. */
export function furtherSteps({ row, extra }: Fee, tonnes: number) {
  const [, ...found] = stepNote.exec(extra?.note ?? '') ?? [];
  const [upTo, more, each] = found.map((text) => Number(text.replace(',', '')));
  if (!upTo || !more || !each || !extra) return undefined;
  const count = Math.max(0, Math.ceil((tonnes - upTo) / each));
  const add = (amount: number) => formatMoney(amount, row.currency);
  return {
    total: (row.amount ?? 0) + (extra.amount ?? 0) + count * more,
    text: `${amountOf(row)} for the licence${count ? ',' : ' and'} ${amountOf(extra)} for processing${count ? ` up to ${upTo} tonnes and ${count} × ${add(more)} for the further ${each} tonnes each` : ''}`,
  };
}

/** Only two parts of one fee in one currency are added, and only when they cover the same. */
export const sumOf = ({ row, extra }: Pick<Fee, 'row' | 'extra'>): number | undefined =>
  extra?.currency === row.currency && extra.per === row.per && !stepNote.test(extra.note ?? '')
    ? (row.amount ?? 0) + (extra.amount ?? 0)
    : undefined;
