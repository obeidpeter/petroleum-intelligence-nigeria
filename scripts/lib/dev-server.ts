import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { basename, join } from 'node:path';

export interface WorkerModule {
  fetch(
    request: Request,
    env?: { REVIEWER_USER_IDS?: string },
    lifetime?: { waitUntil: (work: Promise<unknown>) => void },
  ): Promise<Response>;
}

export interface DevServerOptions {
  /** The worker to use for a request. Rejects when the last build failed. */
  worker: () => Promise<WorkerModule>;
  /** Treats every request as this signed-in reviewer. */
  reviewerId?: string | undefined;
  mapsDir: string;
  /** Every address of each type of page, which the browser tests ask for. */
  pages?: () => Promise<unknown>;
}

const identityHeader = 'oai-authenticated-user-id';
const mobilePage =
  '<!doctype html><title>Mobile viewport QA</title><iframe title="The site at 390 pixels" src="/" style="width:390px;height:790px;border:1px solid #aaa"></iframe>';

const plainText = (message: string, status: number) => new Response(message, { status });

/**
 * Another site can point its own name at this computer, and its pages could then read whatever the
 * server answers, as the reviewer when there is one. The browser still sends that name as the host.
 */
const isOwnName = (host = '') => /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);

/** Serves a built worker over HTTP, in place of the hosting platform, to this computer only. */
export async function startDevServer(
  { worker, reviewerId, mapsDir, pages }: DevServerOptions,
  port: number,
): Promise<Server> {
  const respond = async (request: IncomingMessage): Promise<Response> => {
    const path = request.url ?? '/';
    if (!isOwnName(request.headers.host))
      return plainText('Open this server as localhost or 127.0.0.1.', 403);
    // fetch() knows no request with this method.
    if (request.method === 'TRACE') return plainText('This method is not supported.', 405);
    if (path === '/__qa/mobile')
      return new Response(mobilePage, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (path === '/__qa/pages' && pages) return Response.json(await pages());
    if (path.startsWith('/__qa/maps/'))
      return new Response(await readFile(join(mapsDir, basename(path))), {
        headers: { 'content-type': 'application/json' },
      });
    const env = reviewerId ? { REVIEWER_USER_IDS: reviewerId } : {};
    const current = await worker();
    // This server does not end after a response, so nothing has to be kept awake.
    const lifetime = { waitUntil: () => {} };
    const response = await current.fetch(await toRequest(request, reviewerId), env, lifetime);
    // Tells the browser's developer tools where to find the original source.
    if (path.startsWith('/assets/') && response.ok)
      response.headers.set('SourceMap', `/__qa/maps/${basename(path)}.map`);
    return response;
  };
  const server = createServer(async (request, response) => {
    try {
      const result = await respond(request);
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(Buffer.from(await result.arrayBuffer()));
    } catch (error) {
      console.error(error);
      response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Local server error. The terminal shows the details.');
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function toRequest(message: IncomingMessage, reviewerId?: string): Promise<Request> {
  const headers = new Headers();
  for (const [name, values] of Object.entries(message.headersDistinct))
    for (const value of values ?? []) headers.append(name, value);
  // Only the hosting platform may say who the visitor is, so a client's claim is dropped.
  headers.delete(identityHeader);
  if (reviewerId) headers.set(identityHeader, reviewerId);

  const chunks: Buffer[] = [];
  for await (const chunk of message) chunks.push(chunk as Buffer);
  const method = message.method ?? 'GET';
  // A Request with one of these methods cannot have a body, although a client may send one.
  const hasBody = chunks.length > 0 && method !== 'GET' && method !== 'HEAD';
  return new Request(`http://${message.headers.host}${message.url}`, {
    method,
    headers,
    ...(hasBody ? { body: Buffer.concat(chunks) } : {}),
  });
}
