import { cacheControl } from '../headers.ts';
import type { Context } from '../router.ts';
import type { StaticFile } from '../static-files.ts';

/** Serves the page, its assets and the files in public/. */
export function staticFile(file: StaticFile, { path }: Context): Response {
  return new Response(file.body, {
    headers: {
      'Content-Type': file.type,
      'Cache-Control': path === '/' ? cacheControl.never : cacheControl.revalidate,
    },
  });
}
