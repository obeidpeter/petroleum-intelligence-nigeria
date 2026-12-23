import { cacheControl } from '../headers.ts';
import { failure } from '../respond.ts';
import type { Handler } from '../router.ts';
import { notFoundPage } from '../static-files.ts';

/** Paths that programs ask for: the API, data, scripts, and any file that is not a page. */
const machinePath = /^\/(?:api|data|assets|\.well-known)(?:\/|$)|\.(?!html$)[^./]+$/;

export const notFound: Handler = ({ path, files }) => {
  const page = machinePath.test(path) ? undefined : files[notFoundPage];
  if (!page) return failure('There is nothing at this address.', 404);
  return new Response(page.body, {
    status: 404,
    headers: { 'Content-Type': page.type, 'Cache-Control': cacheControl.never },
  });
};
