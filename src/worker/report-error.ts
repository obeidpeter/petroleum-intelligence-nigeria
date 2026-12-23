import { json } from './respond.ts';

/**
 * Answers a request that failed for a reason nobody planned for, and logs one line about it.
 *
 * The visitor gets a random id to quote and nothing else. The log line has the same id, the route
 * and the place in the code. It leaves out the error message, because a message can repeat a part
 * of the question, and everything that says who asked: address, headers and identity.
 */
export function reportError(error: unknown, method: string, route: string): Response {
  const requestId = crypto.randomUUID();
  const { name, places } = describe(error);
  console.error(
    JSON.stringify({ event: 'request-failed', requestId, method, route, error: name, places }),
  );
  const message = `Something went wrong on the server. Request id: ${requestId}`;
  return json({ error: message, requestId }, 500);
}

/** The kind of error, and the innermost functions it came from as "name line:column". */
function describe(error: unknown): { name: string; places: string[] } {
  if (!(error instanceof Error)) return { name: typeof error, places: [] };
  const { name, message, stack = '' } = error;
  // The stack starts with the message. Without it in sight, no part of the stack is safe to log.
  const start = stack.indexOf(message);
  const frames = start < 0 ? '' : stack.slice(start + message.length);
  const places = [...frames.matchAll(/^\s+at (?:(.+?) \()?.*?:(\d+:\d+)\)?$/gm)]
    .slice(0, 5)
    .map(([, caller = 'anonymous', position]) => `${caller} ${position}`);
  return { name, places };
}
