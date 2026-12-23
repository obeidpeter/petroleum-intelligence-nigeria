import { answerQuestion } from '../../assistant/legacy/index.ts';
import { readJsonObject } from '../read-body.ts';
import { json, Refusal } from '../respond.ts';
import { reviewerFixture } from '../reviewer-fixture.ts';
import { isReviewer } from '../reviewer.ts';
import type { Handler } from '../router.ts';

const maxCharacters = 420;
/** Room for the longest question, even with every character written as an escape. */
const maxBytes = 3000;

export const ask: Handler = async ({ request, env, dataset }) => {
  const { question } = await readJsonObject(request, maxBytes);
  if (typeof question !== 'string' || !question.trim())
    throw new Refusal(`Enter a question between 1 and ${maxCharacters} characters.`, 400);
  if (question.length > maxCharacters)
    throw new Refusal(`The question is too long. Use ${maxCharacters} characters at most.`, 400);
  const record = isReviewer(request, env) ? reviewerFixture.value : undefined;
  return json(answerQuestion(dataset, question, record));
};
