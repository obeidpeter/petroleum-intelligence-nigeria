import { cacheControl, securityHeaders } from '../headers.ts';
import { failure } from '../respond.ts';
import type { Handler } from '../router.ts';

/** Serves the page, its assets and the files in public/. Handles every path without a route. */
export const staticFile: Handler = ({ request, path, files }) => {
  const read = request.method === 'GET' || request.method === 'HEAD';
  const file = read && files[path === '/index.html' ? '/' : path];
  if (!file) return failure('This page could not be found.', 404);
  return new Response(request.method === 'HEAD' ? null : file.body, {
    headers: {
      ...securityHeaders,
      'Content-Type': file.type,
      'Cache-Control': path === '/' ? cacheControl.never : cacheControl.revalidate,
    },
  });
};
