// The one place where the worker asks the assistant.
import type { AskResponse } from '../assistant/contract.ts';
import { answer } from '../assistant/index.ts';
import { contextFor } from '../assistant/pipeline.ts';
import { dateInLagos } from '../shared/today.ts';
import type { SiteData } from '../shared/types.ts';
import { logError } from './report-error.ts';
import { isReviewer } from './reviewer.ts';
import type { Context } from './router.ts';

/**
 * Reads the names in the records before the first question comes. What is prepared is the same for
 * every day, and some hosts have no clock yet when the worker starts.
 */
export function prepare(data: SiteData): void {
  try {
    contextFor(data, data.site.checkedOn);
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
