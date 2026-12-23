import type { SiteData } from '../shared/types.ts';
import { ask } from './handlers/ask.ts';
import { health } from './handlers/health.ts';
import { notFound } from './handlers/not-found.ts';
import { permissions } from './handlers/permissions.ts';
import { restrictedCheck } from './handlers/restricted-check.ts';
import { staticFile } from './handlers/static-file.ts';
import { cacheControl, securityHeaders } from './headers.ts';
import { reportError } from './report-error.ts';
import { failure, Refusal } from './respond.ts';
import { fileAt, type StaticFiles } from './static-files.ts';

/** Settings of the published site. Their values come from outside, so each reader checks its own. */
export interface Env {
  REVIEWER_USER_IDS?: unknown;
}

/** What the worker serves. */
export interface Content {
  dataset: SiteData;
  files: StaticFiles;
  /** A short hash of the built worker. */
  version: string;
}

export interface Context extends Content {
  request: Request;
  env: Env | null | undefined;
  path: string;
}

export type Handler = (context: Context) => Response | Promise<Response>;

type Methods = { GET?: Handler; POST?: Handler };

/** A GET route also answers HEAD, and every route answers OPTIONS. */
const routes: Record<string, Methods> = {
  '/api/permissions': { GET: permissions },
  '/api/restricted-check': { GET: restrictedCheck },
  '/api/ask': { POST: ask },
  '/healthz': { GET: health },
};

/** Builds the worker from its content, so tests can pass their own. */
export function createWorker(content: Content) {
  return {
    async fetch(request: Request, env?: Env | null): Promise<Response> {
      // Named in the log instead of the address, which a visitor can fill with anything.
      let route = 'none';
      let response: Response;
      try {
        const path = new URL(request.url).pathname;
        const file = fileAt(content.files, path);
        const methods: Methods | undefined =
          routes[path] ?? (file && { GET: (context) => staticFile(file, context) });
        if (methods) route = path;
        response = await respond(methods, { ...content, request, env, path });
      } catch (error) {
        response =
          error instanceof Refusal
            ? failure(error.message, error.status)
            : reportError(error, request.method, route);
      }
      const { status, headers } = response;
      for (const [name, value] of Object.entries(securityHeaders)) headers.set(name, value);
      return request.method === 'HEAD' ? new Response(null, { status, headers }) : response;
    },
  };
}

function respond(methods: Methods | undefined, context: Context): Response | Promise<Response> {
  if (!methods) return notFound(context);
  const { method } = context.request;
  const allowed = [...(methods.GET ? ['GET', 'HEAD'] : []), ...(methods.POST ? ['POST'] : [])];
  const Allow = [...allowed, 'OPTIONS'].join(', ');
  // No CORS headers: only pages of this site may call the API.
  if (method === 'OPTIONS')
    return new Response(null, {
      status: 204,
      headers: { Allow, 'Cache-Control': cacheControl.never },
    });
  const handler = method === 'POST' ? methods.POST : methods.GET;
  if (!handler || !allowed.includes(method))
    return failure('This address does not support that method.', 405, { Allow });
  return handler(context);
}
