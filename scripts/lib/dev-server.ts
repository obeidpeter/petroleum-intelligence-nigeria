import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { basename, join } from 'node:path';

export interface WorkerModule {
  fetch(request: Request, env?: { REVIEWER_USER_IDS?: string }): Promise<Response>;
}

export interface DevServerOptions {
  /** The worker to use for a request. Rejects when the last build failed. */
  worker: () => Promise<WorkerModule>;
  /** Treats every request as this signed-in reviewer. */
  reviewerId?: string | undefined;
  mapsDir: string;
}

const identityHeader = 'oai-authenticated-user-id';
const mobilePage =
  '<!doctype html><title>Mobile viewport QA</title><iframe title="Pilot at 390 pixels" src="/" style="width:390px;height:790px;border:1px solid #aaa"></iframe>';

/** Serves a built worker over HTTP, in place of the hosting platform. */
export function createDevServer({ worker, reviewerId, mapsDir }: DevServerOptions): Server {
  const respond = async (request: IncomingMessage): Promise<Response> => {
    const path = request.url ?? '/';
    if (path === '/__qa/mobile')
      return new Response(mobilePage, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (path.startsWith('/__qa/maps/'))
      return new Response(await readFile(join(mapsDir, basename(path))), {
        headers: { 'content-type': 'application/json' },
      });
    const env = reviewerId ? { REVIEWER_USER_IDS: reviewerId } : {};
    const current = await worker();
    const response = await current.fetch(await toRequest(request, reviewerId), env);
    // Tells the browser's developer tools where to find the original source.
    if (path.startsWith('/assets/') && response.ok)
      response.headers.set('SourceMap', `/__qa/maps/${basename(path)}.map`);
    return response;
  };
  return createServer(async (request, response) => {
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
  return new Request('http://localhost' + message.url, {
    method: message.method ?? 'GET',
    headers,
    ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
  });
}
