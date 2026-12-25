// Interpret a bounded request after the exact path. Missing source rows,
// access decisions and unresolved ambiguities cannot turn into facts.
import { answer as exact, type AnswerOptions } from '../../assistant/index.ts';
import { contextFor } from '../../assistant/pipeline.ts';
import type { AskResponse } from '../../assistant/contract.ts';
import type { SiteData } from '../../shared/types.ts';
import { business, facility, glossary, regulator } from './records.ts';
import { series } from './series.ts';
import { cleanQuestion } from './slots.ts';
import { leftOver } from './usage.ts';

export function answer(data: SiteData, question: string, options: AnswerOptions): AskResponse {
  const base = exact(data, question, options);
  if (
    base.kind === 'denied' ||
    base.query.intent === 'restricted' ||
    base.kind === 'clarify' ||
    base.kind === 'help'
  )
    return base;
  const issuer =
    base.kind === 'answer' && base.query.entities.includes('guide/pia-service-permits');
  const output =
    base.kind === 'answer' &&
    base.query.intent === 'series' &&
    base.query.measures.length === 1 &&
    /\b(graph|plot|chart|briefing|brief|csv|spreadsheet|download|export)\b/i.test(question) &&
    !base.links.some((l) => l.href.startsWith('/api/series.csv?'));
  if (!issuer && !output && base.kind !== 'not_covered') return base;
  if (
    !output &&
    (base.coverage ||
      base.query.periods.length ||
      base.query.intent === 'series' ||
      base.title === 'That question could not be answered')
  )
    return base;
  const q = cleanQuestion(question);
  if (!q) return base;
  try {
    const ctx = contextFor(data, options.now, options.role);
    const ask = (s: string) => exact(data, s, options);
    // The words that a proposed reading would leave out. Each route checks how they stand.
    const left = leftOver(question, ctx);
    if (base.query.topic) {
      if (base.query.topic === 'demand')
        return business(q, ctx, ask, left, base.query.topic) ?? base;
      if (base.query.topic === 'undefined-term' && q.includes('fee'))
        return regulator(q, ctx, ask, left) ?? base;
      if (
        base.query.topic === 'asset-activity' &&
        /\b(products?|liquids?)\b/.test(q) &&
        /\b(through|handle|handles)\b/.test(q)
      )
        return facility(q, ctx, ask, left) ?? base;
      return base;
    }
    if (issuer) return regulator(q, ctx, ask, left) ?? base;
    if (output) {
      const r = series(q, ctx, ask, left);
      return r?.kind === 'answer' &&
        r.query.measures[0] === base.query.measures[0] &&
        r.links.some((l) => l.href.startsWith('/api/series.csv?'))
        ? r
        : base;
    }
    return (
      series(q, ctx, ask, left) ??
      regulator(q, ctx, ask, left) ??
      facility(q, ctx, ask, left) ??
      business(q, ctx, ask, left) ??
      glossary(q, ctx, left) ??
      base
    );
  } catch (error) {
    if (!options.onError) throw error;
    options.onError(error);
    return base;
  }
}
