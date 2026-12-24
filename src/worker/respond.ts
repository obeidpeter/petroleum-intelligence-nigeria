import type { Problem } from '../shared/rendering.ts';
import { cacheControl } from './headers.ts';
import type { Context } from './router.ts';

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers: { 'Cache-Control': cacheControl.never, ...headers } });

export const html = (page: string, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(page, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=UTF-8',
      'Cache-Control': cacheControl.never,
      ...headers,
    },
  });

/** Thrown to refuse a request with a reason that the visitor may read. */
export class Refusal extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/**
 * True for addresses that only programs ask for, also when they are written a little wrong. Below
 * /assets there are scripts and styles, which end like a file, and the pages of the facilities.
 */
export const isForPrograms = (path: string): boolean =>
  /^\/+(?:api|data|\.well-known)(?:\/|%2f|$)|^\/+assets(?:\/|%2f).*\.\w+$/i.test(path);

/** True when a browser opens the address for a person. Safari says so in Accept only, up to 16.3. */
export const isOpened = (request: Request): boolean =>
  (request.headers.get('sec-fetch-mode') ?? 'navigate') === 'navigate' &&
  (request.headers.get('accept') ?? '').includes('text/html');

/** Says what went wrong: a page for people and JSON for programs. */
export function failure(
  { request, url, data, pages, client, now }: Context,
  problem: Problem,
  status: number,
  headers: Record<string, string> = {},
): Response {
  const { message, requestId } = problem;
  if (isOpened(request) && !isForPrograms(url.pathname))
    try {
      const found = request.method === 'POST' ? pages.findPage(url.pathname) : undefined;
      const shown = { ...problem, form: found?.acceptsForm ? found.pattern : undefined };
      const page = pages.renderProblem(url, data, now(), { files: client }, shown);
      return html(page, status, headers);
    } catch {
      // The page for errors fails as well, so the reader gets the words alone.
      const text = [message, ...(requestId ? [`Request id: ${requestId}`] : [])].join('\n');
      return new Response(text, {
        status,
        headers: { 'Content-Type': 'text/plain; charset=UTF-8', ...headers },
      });
    }
  return json({ error: message, ...(requestId ? { requestId } : {}) }, status, headers);
}
