import type { ClientFiles, Pages } from '../shared/rendering.ts';
import type { SiteData } from '../shared/types.ts';
import { ask } from './handlers/ask.ts';
import { exportSeries } from './handlers/series-export.ts';
import { feed } from './handlers/feed.ts';
import { find } from './handlers/find.ts';
import { health } from './handlers/health.ts';
import { notFound } from './handlers/not-found.ts';
import { page } from './handlers/page.ts';
import { permissions } from './handlers/permissions.ts';
import { restrictedCheck } from './handlers/restricted-check.ts';
import { sitemap } from './handlers/sitemap.ts';
import { staticFile } from './handlers/static-file.ts';
import { cacheControl, securityHeaders } from './headers.ts';
import { reportError } from './report-error.ts';
import { failure, Refusal } from './respond.ts';
import type { StaticFiles } from './static-files.ts';

/** Settings of the published site. Their values come from outside, so each reader checks its own. */
export interface Env {
  REVIEWER_USER_IDS?: unknown;
}

/** What the host offers to a request. A server on a computer may offer nothing. */
export interface Lifetime {
  /** Lets the worker go on with this work after the response is sent. */
  waitUntil?: (work: Promise<unknown>) => void;
}

/** What the worker serves. */
export interface Content {
  /** Every record, for the pages and the assistant. */
  data: SiteData;
  files: StaticFiles;
  /** A short hash of the built worker. */
  version: string;
  /** Writes the pages. */
  pages: Pages;
  /** The names of the scripts and styles that the pages load. */
  client: ClientFiles;
  now: () => Date;
  /** Gets ready what a later request needs. The first response does not wait for it. */
  warmUp?: (now: Date) => void;
}

export interface Context extends Content {
  request: Request;
  env: Env | null | undefined;
  url: URL;
}

export type Handler = (context: Context) => Response | Promise<Response>;

type Methods = { GET?: Handler; POST?: Handler };

/** A GET route also answers HEAD, and every route answers OPTIONS. */
const routes = new Map<string, Methods>([
  ['/api/permissions', { GET: permissions }],
  ['/api/restricted-check', { GET: restrictedCheck }],
  ['/api/ask', { POST: ask }],
  ['/api/series.csv', { GET: exportSeries }],
  ['/api/find', { GET: find }],
  ['/feed.xml', { GET: feed }],
  ['/sitemap.xml', { GET: sitemap }],
  ['/healthz', { GET: health }],
]);

/**
 * The longest address that is read. A page prints its address and writes it into links, so a longer
 * one costs time and room for each time that it is there. The longest link of this site has a few
 * hundred characters.
 */
const longestAddress = 4000;

/** Builds the worker from its content, so tests can pass their own. */
export function createWorker(content: Content) {
  let isWarm = false;
  /** Work at the start would make the first reader wait, and the host allows a start little time. */
  const warmUp = (lifetime: Lifetime | null | undefined) => {
    if (isWarm || !content.warmUp || !lifetime?.waitUntil) return;
    isWarm = true;
    lifetime.waitUntil(
      new Promise<void>((done) => {
        setTimeout(() => {
          content.warmUp?.(content.now());
          done();
        });
      }),
    );
  };
  return {
    async fetch(request: Request, env?: Env | null, lifetime?: Lifetime | null): Promise<Response> {
      const isTooLong = request.url.length > longestAddress;
      const url = isTooLong
        ? new URL('/', request.url.slice(0, longestAddress))
        : new URL(request.url);
      const context: Context = { ...content, request, env, url };
      // Named in the log instead of the address, which a visitor can fill with anything.
      let name = 'none';
      let response: Response;
      try {
        if (isTooLong) throw new Refusal('This address is too long.', 414);
        const route = findRoute(context);
        if (route) name = route.name;
        response = await respond(route?.methods, context);
      } catch (error) {
        response =
          error instanceof Refusal
            ? failure(context, { title: 'Request refused', message: error.message }, error.status)
            : reportError(error, context, name);
      }
      const { status, headers } = response;
      for (const [name, value] of Object.entries(securityHeaders)) headers.set(name, value);
      warmUp(lifetime);
      return request.method === 'HEAD' ? new Response(null, { status, headers }) : response;
    },
  };
}

function findRoute({ url, files, pages }: Context): { name: string; methods: Methods } | undefined {
  const path = url.pathname;
  const methods = routes.get(path);
  if (methods) return { name: path, methods };
  const file = Object.hasOwn(files, path) ? files[path] : undefined;
  if (file) return { name: path, methods: { GET: (context) => staticFile(file, context) } };
  const found = pages.findPage(path);
  return (
    found && {
      name: found.pattern,
      methods: { GET: page, ...(found.acceptsForm ? { POST: page } : {}) },
    }
  );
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
  if (!handler || !allowed.includes(method)) {
    const message = 'This address does not support that method.';
    return failure(context, { title: 'Request refused', message }, 405, { Allow });
  }
  return handler(context);
}
