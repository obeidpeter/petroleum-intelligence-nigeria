// The one place where the worker asks the assistant.
import type { AskResponse } from '../assistant/contract.ts';
import { answer } from './understanding/index.ts';
import { dateInLagos } from '../shared/today.ts';
import type { SiteData } from '../shared/types.ts';
import { labelInText } from '../shared/words.ts';
import { logError } from './report-error.ts';
import { isReviewer } from './reviewer.ts';
import type { Context } from './router.ts';

/**
 * Gets the assistant ready for the questions of this day before the first one comes: it answers one
 * that nobody sees. A question about permits needs the most of what is there, so the first question
 * of a reader finds nearly all of it ready, whatever it is about.
 */
export function prepare(data: SiteData, now: string): void {
  try {
    const [route] = data.routes;
    if (route) answer(data, `Which permits do I need for ${labelInText(route.name)}?`, { now });
  } catch {
    // The pages need no assistant. The first question meets the same mistake and reports it.
  }
}

/**
 * Answers a question for the visitor who sent this request, on this day in Lagos. When the assistant
 * fails, the visitor gets an answer that says so, and the log one line without the question.
 */
export const answerFor = (question: string, context: Context, route: string): AskResponse =>
  answer(context.data, question, {
    now: dateInLagos(context.now()),
    role: isReviewer(context.request, context.env) ? 'reviewer' : 'public',
    onError: (error) => logError(error, context, route),
  });
