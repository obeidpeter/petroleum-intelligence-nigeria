import { failure } from './respond.ts';
import type { Context } from './router.ts';

/**
 * Answers a request that failed for a reason nobody planned for, and logs one line about it. The
 * visitor gets a random id to quote and nothing else. The log line has the same id.
 */
export function reportError(error: unknown, context: Context, route: string): Response {
  const requestId = logError(error, context, route);
  const problem = {
    title: 'This page could not be made',
    message: 'Something went wrong on the server. Try again in a few minutes.',
    requestId,
  };
  return failure(context, problem, 500);
}

/**
 * Logs one line about an error and returns the id in it. `route` is the address as the site names
 * it, never as the visitor wrote it.
 *
 * The line has the route and the place in the code. It leaves out the error message, because a
 * message can repeat a part of the question, and everything that says who asked: address, headers
 * and identity.
 */
export function logError(error: unknown, { request }: Context, route: string): string {
  const requestId = crypto.randomUUID();
  const { name, places } = describe(error);
  const line = { event: 'request-failed', requestId, method: request.method, route };
  console.error(JSON.stringify({ ...line, error: name, places }));
  return requestId;
}

/** The kind of error, and the innermost functions it came from as "name line:column". */
function describe(error: unknown): { name: string; places: string[] } {
  if (!(error instanceof Error)) return { name: typeof error, places: [] };
  const name: unknown = error.name; // Code can set it to anything.
  const places = [...frames(error).matchAll(/^\s+at (?:(.+?) \()?.*?:(\d+:\d+)\)?$/gm)]
    .slice(0, 5)
    .map(([, caller = 'anonymous', position]) => `${caller} ${position}`);
  return { name: typeof name === 'string' ? name : 'Error', places };
}

/**
 * The part of the stack after the message, or nothing when it is unclear where the message ends.
 * An error can get another message after its stack was written, which then still has the old one.
 */
function frames(error: Error): string {
  try {
    const { message, stack = '' } = error;
    // The stack starts with "TypeError: message", or "TypeError" when the message is empty.
    const heading = message ? `: ${message}\n` : '\n';
    const start = stack.indexOf(heading);
    if (start < 0 || stack.slice(0, start).includes(':')) return '';
    return stack.slice(start + heading.length);
  } catch {
    // The stack is not text, or could not be written. The visitor still needs an answer.
    return '';
  }
}
