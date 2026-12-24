// Several months as one figure, and months put together into quarters or years.
import { quarterOf } from '../../shared/periods.ts';
import type { Calculation, Context, PeriodValue, SeriesView } from '../contract.ts';
import { mean, shareIn, sumVolume } from './calculate.ts';
import { totalIn } from './units.ts';
import { unique } from '../../shared/unique.ts';

/** A quarter, a year, or any other time with a name. */
export interface Group {
  /** "2025" or "Q2 2026". */
  label: string;
  /** Its months that were asked for, in order. */
  months: readonly string[];
  /** How many months it has in the calendar. */
  size: number;
}

/** The quarters or years that the months lie in. */
export function groupsBy(by: 'quarter' | 'year', months: readonly string[]): Group[] {
  const labelOf = (month: string) =>
    by === 'year' ? month.slice(0, 4) : quarterOf(month).split('-').reverse().join(' ');
  return unique(months.map(labelOf)).map((label) => ({
    label,
    months: months.filter((month) => labelOf(month) === label),
    size: by === 'year' ? 12 : 3,
  }));
}

/** One time of the question as such a group. A name is kept for a quarter and a year only. */
export function groupOf(period: PeriodValue | undefined, months: readonly string[]): Group {
  const label = (period?.form === 'span' && period.label) || '';
  const [, quarter, year] = /^(Q\d )?(20\d\d)$/.exec(label) ?? [];
  return { label: year ? label : '', months, size: quarter ? 3 : year ? 12 : months.length };
}

/**
 * What several months come to when nobody says how: the total of a volume, the average of a rate, a
 * price or a count, and for a percentage the total of one divided by the total of the other. `how`
 * is for a question that does say it.
 */
export function overall(
  view: SeriesView,
  months: readonly string[],
  { measures }: Pick<Context, 'measures'>,
  how?: 'mean' | 'sum',
): Calculation {
  const { quantity, formula } = view.measure;
  if (how === 'sum' || (!how && quantity === 'volume')) return sumVolume(view, months);
  const simple = mean(view, months);
  if (how || formula?.kind !== 'share') return simple;
  const [part, whole] = [measures.get(formula.part), measures.get(formula.whole)];
  const { value, digits, notes } = part && whole ? shareIn(part, whole, simple.used) : simple;
  return { ...simple, value, digits, notes };
}

/**
 * `overall` for parts of these months. Totals are in the unit that was asked for, with one scale for
 * all of them, so that they stand side by side: "95 billion litres and 0.9 billion litres".
 */
export function overallFor(
  view: SeriesView,
  months: readonly string[],
  ctx: Pick<Context, 'measures'>,
  how?: 'mean' | 'sum',
  asked?: string,
): (part: readonly string[]) => Calculation {
  const unit = asked && totalIn(sumVolume(view, months), asked).unit;
  return (part) => {
    const result = overall(view, part, ctx, how);
    return unit ? totalIn(result, unit) : result;
  };
}
