// Months are counted from the year 0 here, so that a month and a number of months can be added. Below
// 12, a count is a month whose year is not known yet: "June" is 5, and June 2026 is 24317.
import { addMonths, monthsBetween } from '../../../shared/periods.ts';
import type { PeriodValue } from '../../contract.ts';

/** Months that follow each other. */
export interface Months {
  first?: number;
  length?: number;
  /** A quarter, half or year has its own name: "Q3 2026", but not "July to September 2026". */
  name?: 'Q' | 'H' | 'Y' | undefined;
  /** "Last month" and "two months ago". */
  relative?: true;
}

export const unread: PeriodValue = { form: 'unread' };

export const countOf = (month: string) => 24_000 + monthsBetween('2000-01', month);
export const monthAt = (count: number) => addMonths('2000-01', count - 24_000);
export const lastOf = ({ first = 0, length = 1 }: Months) => first + length - 1;

/** What the engine calls these months. The site can have none far from the years it covers. */
export function nameMonths(months: Months | undefined): PeriodValue {
  const { first = 0, length = 1, name, relative } = months ?? {};
  const last = lastOf({ first, length });
  if (first < 24_012 || last > 25_187) return unread;
  const [from, to] = [monthAt(first), monthAt(last)];
  if (first === last) return { form: 'month', month: from, ...(relative && { relative }) };
  const year = from.slice(0, 4);
  const label = name === 'Y' ? year : `${name}${(first % 12) / length + 1} ${year}`;
  return { form: 'span', from, to, ...(name && { label }) };
}

/** From one time to another, both included. */
export function spanBetween(one: Months, two: Months | undefined): PeriodValue {
  const ends = [nameMonths(one), nameMonths(two)] as const;
  // "From June 2025 to 2026" does not say where it ends.
  const isVague = two?.name === 'Y' && one.name !== 'Y';
  if (isVague || ends.includes(unread) || lastOf(two as Months) < lastOf(one)) return unread;
  return {
    form: 'span',
    from: monthAt(one.first as number),
    to: monthAt(lastOf(two as Months)),
    ...(one.length === two?.length && { ends }),
  };
}

/** Everything on one side of a time. */
export function sideOf(months: Months, side: string): PeriodValue {
  if (nameMonths(months) === unread) return unread;
  const { first = 0, length = 1 } = months;
  const span = { form: 'span', from: 'first', to: 'latest' } as const;
  if (side === 'since') return { ...span, from: monthAt(first) };
  if (side === 'after') return { ...span, from: monthAt(first + length) };
  return { ...span, to: monthAt(side === 'until' ? lastOf(months) : first - 1) };
}
