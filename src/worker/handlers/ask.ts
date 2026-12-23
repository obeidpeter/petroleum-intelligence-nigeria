import { answerQuestion } from '../../assistant/legacy/index.ts';
import { failure, json } from '../respond.ts';
import { reviewerFixture } from '../reviewer-fixture.ts';
import { isReviewer } from '../reviewer.ts';
import type { Handler } from '../router.ts';

export const ask: Handler = async ({ request, env, dataset }) => {
  if (!request.headers.get('content-type')?.includes('application/json'))
    return failure('Use JSON.', 415);
  const raw = await request.text();
  if (raw.length > 3000) return failure('The question is too long.', 413);
  let question: unknown;
  try {
    ({ question } = JSON.parse(raw) as { question?: unknown });
  } catch {
    return failure('Use a valid JSON object.', 400);
  }
  if (typeof question !== 'string' || !question.trim() || question.length > 420)
    return failure('Enter a question between 1 and 420 characters.', 400);
  const record = isReviewer(request, env) ? reviewerFixture.value : undefined;
  return json(answerQuestion(dataset, question, record));
};
