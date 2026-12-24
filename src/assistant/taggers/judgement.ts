// What "best", "worse" and "cheapest" ask for. The words alone do not say it, because it depends on
// the figure: more flaring or shrinkage is worse, and more of anything else is better. Which price is better
// depends on who asks. And nothing but a price can be cheap: "the cheapest month for gas exports" is
// not the one with the lowest.
import type { Context, OperationValue, Question, Span } from '../contract.ts';
import { hasWord } from './span.ts';

export const costing = /^(cheap(er|est)?|expensive|pricey|costl(y|ier|iest)|dear(er|est))$/;
const judging = /\b(best|better|wors\w+|improv\w+)\b/i;
const opposite = {
  up: 'down',
  down: 'up',
  highest: 'lowest',
  lowest: 'highest',
  max: 'min',
  min: 'max',
} as const;
const flip = <Word extends string | undefined>(word: Word): Word =>
  (opposite[word as keyof typeof opposite] ?? word) as Word;

const idsOf = (span: Span) => (span.type === 'measure' ? span.value.ids : []);
const isPrice = (id: string, { measures }: Context) =>
  measures.get(id)?.measure.quantity === 'price';

/** False for a figure that is no price, in a question about what is cheap. */
export const isPriced = (span: Span, { tokens }: Question, ctx: Context): boolean =>
  idsOf(span).every((id) => isPrice(id, ctx)) || !hasWord(tokens, costing);

/** The spans, with the calculations as they are meant for the figures in the question. */
export function judged(spans: readonly Span[], ctx: Context): Span[] {
  const ids = spans.flatMap(idsOf);
  const all = (fits: (id: string) => boolean) => ids.length > 0 && ids.every(fits);
  const isWorse = all((id) => /^gas-(flared|shrinkage)/.test(id));
  const isUnclear = all((id) => isPrice(id, ctx));
  const meant = ({ name, order, direction, ...rest }: OperationValue): OperationValue => ({
    ...rest,
    name: isWorse ? flip(name) : name,
    ...(order && { order: isWorse ? flip(order) : order }),
    ...(direction && isWorse && { direction: flip(direction) }),
  });
  return spans.map((span) =>
    (isWorse || isUnclear) && span.type === 'operation' && judging.test(span.surface)
      ? { ...span, value: meant(span.value) }
      : span,
  );
}
