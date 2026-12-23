// Plays the web sites of publishers on this computer. No test asks a real one.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { TestContext } from 'node:test';
import { listenHttp } from './http.ts';

export type Page = (request: IncomingMessage, response: ServerResponse) => void;

/** An answer without content. */
export const answer =
  (status: number, headers: Record<string, string> = {}): Page =>
  (_, response) =>
    void response.writeHead(status, headers).end();
export const redirect = (location: string, status = 301) => answer(status, { location });
export const robots =
  (text: string): Page =>
  (_, response) =>
    void response.end(text);

/** Serves the pages and records every request. Without a page of its own, robots.txt is missing. */
export async function site(t: TestContext, pages: Record<string, Page>) {
  const requests: string[] = [];
  const seen: IncomingMessage[] = [];
  const times: { start: number; end: number }[] = [];
  const port = await listenHttp(t, (request, response) => {
    requests.push(`${request.method} ${request.url}`);
    seen.push(request);
    const time = { start: performance.now(), end: Infinity };
    times.push(time);
    response.on('close', () => (time.end = performance.now()));
    (pages[request.url ?? ''] ?? answer(404))(request, response);
  });
  return { origin: `http://127.0.0.1:${port}`, port, requests, seen, times };
}

/** Sends every request of this process to a server on this computer, or to a port nobody uses. */
export function redirectWeb(t: TestContext, originFor: (url: URL) => string) {
  const { fetch } = globalThis;
  t.mock.method(globalThis, 'fetch', (address: URL, options: RequestInit) =>
    fetch(new URL(address.pathname, originFor(address)), options),
  );
}
