// The one place where overlapping spans are settled.
import type { Context, Question, Span, SpanType, Tagger } from '../contract.ts';
import { withNamedMonths } from './extreme-month.ts';
import { judged, isPriced } from './judgement.ts';
import { unique } from '../../shared/unique.ts';

interface Tagged {
  span: Span;
  tagger: Tagger;
}

/**
 * Decides which spans stay when several cover the same words:
 *
 * 1. A tagger may decide between one of its spans and a rival, with settle(). When both taggers do
 *    and they disagree, neither counts.
 * 2. Otherwise the span with more words stays: "oil price" is a subject of its own, not the measure
 *    "oil".
 * 3. Equally long spans stay together. "Condensate" is a measure and a glossary term, and the
 *    intents compete for it. This cannot hide a misunderstanding, because an answer has to use a
 *    span for every word.
 * 4. A transparent span, which is a name made of ordinary words, never removes one that is not:
 *    the glossary term "daily average" leaves the operation "average" in place. It is removed by a
 *    longer transparent span and by a longer proper name, and by nothing else.
 * 5. A topic removes nothing by its length. It says what the whole question is about, and "petrol
 *    stations in Kano" still names a business route and a state.
 * 6. A measure known by a part of its name only is a guess. It removes nothing, and every longer
 *    span over all its words removes it: "production" in "deferred production", "petrol" in "petrol
 *    stations", and "price" in a subject such as "the price of petrol". It also gives way to the
 *    name of a map layer or a record over the same words: "gas plants".
 * 7. A topic goes when the question rules it out, "sold locally, not exported", and when other
 *    figures have all its words: "petrol supply compared to imports" is not about who imports.
 */
export function resolveOverlaps(tagged: readonly Tagged[], q: Question, ctx: Context): Span[] {
  const denials = tagged.flatMap(({ span }) => (span.type === 'polarity' ? [span] : []));
  /** "No gas in my area" is the subject itself, and rules out nothing. */
  const isRuledOut = (topic: readonly number[]) =>
    denials.some(
      ({ tokens, value }) =>
        value.negates.some((at) => topic.includes(at)) && !tokens.every((at) => topic.includes(at)),
    );
  const all = tagged.filter(({ span }) =>
    span.type === 'topic' ? !isRuledOut(span.tokens) : isPriced(span, q, ctx),
  );
  const settled = new Map<Span, Set<Span>>();
  /** True when the first span is stronger by a decision of a tagger. */
  const beats = (a: Tagged, b: Tagged): boolean => {
    const own = a.tagger.settle?.(a.span, b.span, q, ctx);
    const other = b.tagger.settle?.(b.span, a.span, q, ctx);
    if (own === undefined) return other === 'rival';
    return own === 'own' && other !== 'own';
  };
  const rivals = rivalsOf(all);
  for (const a of all)
    for (const b of rivals(a))
      if (a.tagger !== b.tagger && beats(a, b))
        settled.set(b.span, (settled.get(b.span) ?? new Set()).add(a.span));

  const kept = new Set<Span>();
  const bySize = all.toSorted(
    (a, b) =>
      b.span.tokens.length - a.span.tokens.length ||
      Number(isGuess(a.span)) - Number(isGuess(b.span)),
  );
  const losesTo = (span: Span, rival: Span) => {
    if (settled.get(span)?.has(rival)) return true;
    if (settled.get(rival)?.has(span)) return false;
    if (isGuess(rival)) return false;
    if (isGuess(span) && span.tokens.every((at) => rival.tokens.includes(at)))
      return rival.tokens.length > span.tokens.length || isRecord(rival);
    if (rival.transparent && !span.transparent) return false;
    if (span.transparent && !rival.transparent && !isProperName(rival)) return false;
    if (rival.type === 'topic') return false;
    return rival.tokens.length > span.tokens.length;
  };
  // A span that lost to a kept one is out. One that lost only to a span that is out itself stays.
  for (const item of bySize.toSorted(
    (a, b) => Number(settled.has(a.span)) - Number(settled.has(b.span)),
  ))
    if (!rivals(item).some(({ span }) => kept.has(span) && losesTo(item.span, span)))
      kept.add(item.span);
  const measured = new Set(
    [...kept].flatMap((span) => (span.optional || isFigure(span) ? span.tokens : [])),
  );
  return [...kept]
    .filter(
      (span) =>
        span.type !== 'topic' ||
        !span.tokens.every((at) => measured.has(at) || /^(and|or)$/.test(q.tokens[at]?.text ?? '')),
    )
    .sort((a, b) => a.start - b.start || a.end - b.end || compareTypes(a.type, b.type));
}

/** The other spans over the same words. Looked up by word, because a question can have hundreds. */
function rivalsOf(all: readonly Tagged[]): (item: Tagged) => Tagged[] {
  const byToken = new Map<number, Tagged[]>();
  for (const item of all)
    for (const token of item.span.tokens) {
      const own = byToken.get(token);
      if (own) own.push(item);
      else byToken.set(token, [item]);
    }
  return (item) =>
    unique(
      item.span.tokens.flatMap((token) =>
        (byToken.get(token) ?? []).filter(({ span }) => span !== item.span),
      ),
    );
}

const isGuess = (span: Span) => span.type === 'measure' && span.value.partial === true;

/** One figure of the site, known by its full name. */
const isFigure = (span: Span) =>
  span.type === 'measure' && !span.value.partial && span.value.ids.length === 1;

const isRecord = (span: Span) => span.type === 'entity' && span.value.kind !== 'term';

const isProperName = ({ type }: Span) => type === 'entity' || type === 'place';

const compareTypes = (a: SpanType, b: SpanType) => (a < b ? -1 : a > b ? 1 : 0);

/** Asks every tagger and settles the overlaps. */
export function tag(q: Question, taggers: readonly Tagger[], ctx: Context): Span[] {
  const all = taggers.flatMap((tagger) => tagger.tag(q, ctx).map((span) => ({ span, tagger })));
  return judged(withNamedMonths(q, resolveOverlaps(all, q, ctx), ctx), ctx);
}
