// The first assistant, kept unchanged until the new one replaces it.
import type { Answer, Dataset } from '../../shared/types.ts';
import { assets } from './assets.ts';
import { glossary } from './glossary.ts';
import { unclearMeasure } from './measure.ts';
import { notCovered } from './not-covered.ts';
import type { LegacyIntent } from './question.ts';
import { reconciliation } from './reconciliation.ts';
import { restricted } from './restricted.ts';
import { series } from './series.ts';
import { state } from './state.ts';

/** The order matters: the first intent that returns an answer wins. */
const intents: LegacyIntent[] = [
  restricted,
  reconciliation,
  glossary,
  assets,
  state,
  notCovered,
  unclearMeasure,
  series,
];

/**
 * Answers a question by matching words in it. Pass the reviewer-only record for a reviewer, and
 * nothing for anybody else.
 */
export function answerQuestion(data: Dataset, input: string, reviewerRecord?: string): Answer {
  const question = { data, q: input.toLowerCase().replace(/[’‘]/g, "'"), reviewerRecord };
  for (const intent of intents) {
    const answer = intent(question);
    if (answer) return answer;
  }
  // unclearMeasure and series answer every question between them.
  throw new Error('No intent answered the question');
}
