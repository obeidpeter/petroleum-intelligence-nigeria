import { cleanQuestion, longestQuestion, tooLongQuestion } from '../../shared/asking.ts';
import { answerFor } from '../assistant.ts';
import { readJsonObject } from '../read-body.ts';
import { json, Refusal } from '../respond.ts';
import type { Handler } from '../router.ts';

/** Room for the longest question, even with every character written as an escape. */
const maxBytes = 3000;

export const ask: Handler = async (context) => {
  const { question } = await readJsonObject(context.request, maxBytes, tooLongQuestion);
  if (typeof question !== 'string' || !cleanQuestion(question))
    throw new Refusal(`Enter one question between 1 and ${longestQuestion} characters.`, 400);
  if (question.length > longestQuestion) throw new Refusal(tooLongQuestion, 400);
  return json(answerFor(cleanQuestion(question), context, '/api/ask'));
};
