// Several months as one figure.
import type { Calculation, Context, SeriesView } from '../contract.ts';
import { mean, share, sumVolume } from './calculate.ts';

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
  const { value, digits, notes } = part && whole ? share(part, whole, simple.used) : simple;
  return { ...simple, value, digits, notes };
}
