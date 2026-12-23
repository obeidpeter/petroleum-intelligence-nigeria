import type { SiteData } from '../shared/types.ts';
import type { AskResponse, Role } from './contract.ts';
import { contextFor, trace } from './pipeline.ts';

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
  if (!onError) return trace(question, contextFor(data, now, role)).response;
  try {
    return trace(question, contextFor(data, now, role)).response;
  } catch (error) {
    onError(error);
    return {
      kind: 'not_covered',
      title: 'That question could not be answered',
      interpretation: 'Something went wrong on this site, not in your question.',
      query: { intent: 'none', operation: 'none', measures: [], periods: [], entities: [] },
      blocks: [],
      citations: [],
      links: [],
    };
  }
}
