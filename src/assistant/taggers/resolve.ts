// The one place where overlapping spans are settled.
import type { Context, Question, Span, SpanType, Tagger } from '../contract.ts';
import { overlaps } from './span.ts';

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
 */
export function resolveOverlaps(
  all: readonly Tagged[],
  question: Question,
  context: Context,
): Span[] {
  const settled = new Map<Span, Set<Span>>();
  /** True when the first span is stronger by a decision of a tagger. */
  const beats = (a: Tagged, b: Tagged): boolean => {
    const own = a.tagger.settle?.(a.span, b.span, question, context);
    const other = b.tagger.settle?.(b.span, a.span, question, context);
    if (own === undefined) return other === 'rival';
    return own === 'own' && other !== 'own';
  };
  for (const a of all)
    for (const b of all)
      if (a.span !== b.span && a.tagger !== b.tagger && overlaps(a.span, b.span) && beats(a, b))
        settled.set(b.span, (settled.get(b.span) ?? new Set()).add(a.span));

  const kept: Span[] = [];
  const bySize = all.map(({ span }) => span).sort((a, b) => b.tokens.length - a.tokens.length);
  const losesTo = (span: Span, rival: Span) => {
    if (settled.get(span)?.has(rival)) return true;
    if (settled.get(rival)?.has(span)) return false;
    return rival.tokens.length > span.tokens.length && overlaps(span, rival);
  };
  // A span that lost to a kept one is out. One that lost only to a span that is out itself stays.
  for (const span of bySize.toSorted((a, b) => Number(settled.has(a)) - Number(settled.has(b))))
    if (!kept.some((rival) => losesTo(span, rival))) kept.push(span);
  return kept.sort((a, b) => a.start - b.start || a.end - b.end || compareTypes(a.type, b.type));
}

const compareTypes = (a: SpanType, b: SpanType) => (a < b ? -1 : a > b ? 1 : 0);

/** Asks every tagger and settles the overlaps. */
export function tag(question: Question, taggers: readonly Tagger[], context: Context): Span[] {
  const all = taggers.flatMap((tagger) =>
    tagger.tag(question, context).map((span) => ({ span, tagger })),
  );
  return resolveOverlaps(all, question, context);
}
