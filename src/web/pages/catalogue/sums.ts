// The sums that the build checks for a series: which parts have to come to which total, how close
// they come, and the months in which the figures of the publisher do not add up.
import { formatCount, formatPercentChange, formatQuantity } from '../../../shared/format.ts';
import { withoutNoise } from '../../../shared/measures.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { isWithin } from '../../../shared/tolerance.ts';
import { pageUnitOf } from '../../../shared/units.ts';
import type { RecordOf, Site } from '../../lib/site.ts';

type Series = RecordOf<'series'>;

export interface CheckedSum {
  title: string;
  total: { id: string; name: string };
  parts: { id: string; name: string }[];
  /** How many months were added up, and how many of them come to the total. */
  months: number;
  right: number;
  /** "0.1 million litres a day". Undefined when the sum has to be exact. */
  within?: string;
  /** Months that have a total and lack one of the parts. */
  incomplete: number;
  /** The months in which the parts do not come to the total, each with what the record says. */
  exceptions: { month: string; note: string }[];
}

/** Every sum that this series is the total or a part of. */
export const sumsOf = (site: Site, id: string): CheckedSum[] =>
  site.balances
    .filter(({ total, parts }) => total === id || parts.includes(id))
    .map((balance) => checkSum(site, balance));

function checkSum(site: Site, balance: RecordOf<'balances'>): CheckedSum {
  const { title, tolerance, exceptions } = balance;
  const total = site.get('series', balance.total);
  const parts = balance.parts.map((id) => site.get('series', id));
  const months = total.observations.flatMap(({ period, value }) => {
    if (value === null) return [];
    const values = parts.map((part) => valueIn(part, period));
    const sum = values.reduce<number>((all, own) => all + (own ?? 0), 0);
    return [{ value, sum, isComplete: values.every((own) => own !== null) }];
  });
  const complete = months.filter(({ isComplete }) => isComplete);
  const { absolute = 0, relative = 0 } = tolerance;
  const right = complete.filter(({ value, sum }) =>
    isWithin(sum, value, Math.max(absolute, relative * value)),
  );
  const { unit, factor } = pageUnitOf(total.unit) ?? { unit: total.unit, factor: 1 };
  const leeway = withoutNoise(absolute * factor);
  const within = [
    ...(leeway ? [formatQuantity(leeway, unit, decimalsIn(leeway))] : []),
    ...(relative ? [`${formatPercentChange(relative * 100).slice(1)} of the total`] : []),
  ].join(' or ');
  const nameOf = ({ id, shortName }: Series) => ({ id, name: shortName });
  return {
    title,
    total: nameOf(total),
    parts: parts.map(nameOf),
    months: complete.length,
    right: right.length,
    ...(within ? { within } : {}),
    incomplete: months.length - complete.length,
    exceptions: exceptions.map(({ period, note }) => ({ month: formatPeriod(period), note })),
  };
}

const valueIn = ({ observations }: Series, month: string) =>
  observations.find(({ period }) => period === month)?.value ?? null;

const decimalsIn = (value: number) => String(value).split('.')[1]?.length ?? 0;

/** What the check found: "In all 28 months the parts come to the total, within 0.1 million litres a day." */
export function describeSum({ months, right, within, incomplete, exceptions }: CheckedSum): string {
  if (!months) return 'No month has every figure yet, so nothing could be added up.';
  const close = within ? `within ${within}` : 'exactly';
  const result =
    right === months
      ? `In all ${formatCount(months, 'month')} with every figure, the parts come to the total ${close}.`
      : `In ${right} of ${formatCount(months, 'month')} with every figure, the parts come to the total ${close}.`;
  return [
    result,
    ...(exceptions.length ? ['The figures of the publisher do not add up in the others.'] : []),
    ...(incomplete
      ? [
          `${formatCount(incomplete, 'month').replace(/^./, (sign) => sign.toUpperCase())} could not be checked, because one of the parts has no figure.`,
        ]
      : []),
  ].join(' ');
}
