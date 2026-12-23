import type { Dataset } from '../shared/types.ts';
import { ask } from './handlers/ask.ts';
import { dataset } from './handlers/dataset.ts';
import { permissions } from './handlers/permissions.ts';
import { restrictedCheck } from './handlers/restricted-check.ts';
import { staticFile } from './handlers/static-file.ts';
import type { StaticFiles } from './static-files.ts';

export interface Env {
  REVIEWER_USER_IDS?: string;
}

/** What the worker serves. */
export interface Content {
  dataset: Dataset;
  files: StaticFiles;
}

export interface Context extends Content {
  request: Request;
  env: Env;
  path: string;
}

export type Handler = (context: Context) => Response | Promise<Response>;

/** A GET route also answers HEAD. */
const routes: { method: 'GET' | 'POST'; path: string; handler: Handler }[] = [
  { method: 'GET', path: '/data/public.json', handler: dataset },
  { method: 'GET', path: '/api/permissions', handler: permissions },
  { method: 'GET', path: '/api/restricted-check', handler: restrictedCheck },
  { method: 'POST', path: '/api/ask', handler: ask },
];

/** Builds the worker from its content, so tests can pass their own. */
export function createWorker(content: Content) {
  return {
    async fetch(request: Request, env: Env = {}): Promise<Response> {
      const path = new URL(request.url).pathname;
      const method = request.method === 'HEAD' ? 'GET' : request.method;
      const route = routes.find((item) => item.method === method && item.path === path);
      return (route?.handler ?? staticFile)({ ...content, request, env, path });
    },
  };
}
