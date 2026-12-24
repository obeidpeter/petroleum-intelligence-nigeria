// The one place where the worker asks the assistant.
import type { AskResponse } from '../assistant/contract.ts';
import { answer } from '../assistant/index.ts';
import { contextFor } from '../assistant/pipeline.ts';
import { dateInLagos } from '../shared/today.ts';
import type { SiteData } from '../shared/types.ts';
import { labelInText } from '../shared/words.ts';
import { logError } from './report-error.ts';
import { isReviewer } from './reviewer.ts';
import type { Context } from './router.ts';

/**
 * Gets the assistant ready before the first question comes: it reads the names in the records and
 * answers one question that nobody sees. A question about permits needs the most of what is there,
 * so the first question of a reader finds nearly all of it ready, whatever it is about. Some hosts
 * have no clock yet when the worker starts, so the day is that of the records.
 */
export function prepare(data: SiteData): void {
  try {
    const now = data.site.checkedOn;
    contextFor(data, now);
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
