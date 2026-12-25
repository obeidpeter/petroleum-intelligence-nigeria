import type { SiteData } from '../shared/types.ts';
import type { AskResponse, Role } from './contract.ts';
import { contextFor, trace } from './pipeline.ts';
import { noQuery } from './respond/blocks.ts';

import { analyse } from './analysis-request.ts';
import { refineFacilities } from './facilities.ts';
import { refineGuidance } from './guidance.ts';
import { refineQuantities } from './quantities.ts';

export interface AnswerOptions {
  /** Today, as YYYY-MM-DD. */
  now: string;
  /** What the visitor may see. "public" when left out. */
  role?: Role;
  /**
   * With this, a mistake in the assistant is reported here and the visitor gets a refusal. Without
   * it, the error is thrown, as tests need.
   */
  onError?: (error: unknown) => void;
}

/** Answers one question from the data alone. The same input always gives the same answer. */
export function answer(
  data: SiteData,
  question: string,
  { now, role, onError }: AnswerOptions,
): AskResponse {
  const resolve = () => {
    const ctx = contextFor(data, now, role);
    const { response, question: tagged } = trace(question, ctx);
    // Never reinterpret a denial. Rephrases get one fresh pass through the same
    // validator under the original permissions and can never recursively retry.
    if (response.kind === 'denied' || response.query.intent === 'restricted') return response;
    const ask = (text: string) => trace(text, ctx).response;
    return (
      analyse(tagged, ctx, response) ??
      refineFacilities(question, ctx, response, ask) ??
      refineGuidance(question, ctx, response, ask) ??
      refineQuantities(question, ctx, response, ask) ??
      response
    );
  };
  if (!onError) return resolve();
  try {
    return resolve();
  } catch (error) {
    onError(error);
    return {
      kind: 'not_covered',
      title: 'That question could not be answered',
      interpretation: 'Something went wrong on this site, not in your question.',
      query: noQuery,
      blocks: [],
      citations: [],
      links: [],
    };
  }
}
