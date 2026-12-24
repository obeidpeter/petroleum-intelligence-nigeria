import { answerFor } from '../assistant.ts';
import { readJsonObject } from '../read-body.ts';
import { json, Refusal } from '../respond.ts';
import type { Handler } from '../router.ts';

const maxCharacters = 420;
/** Room for the longest question, even with every character written as an escape. */
const maxBytes = 3000;
/** Never a part of it: the end of a question often holds what narrows it down. */
const tooLong = `This question is too long. The assistant reads ${maxCharacters} characters at most, so ask in fewer words, or ask one thing at a time.`;

export const ask: Handler = async (context) => {
  const { question } = await readJsonObject(context.request, maxBytes, tooLong);
  if (typeof question !== 'string' || !question.trim())
    throw new Refusal(`Enter one question between 1 and ${maxCharacters} characters.`, 400);
  if (question.length > maxCharacters) throw new Refusal(tooLong, 400);
  return json(answerFor(question, context, '/api/ask'));
};
