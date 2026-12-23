import { cacheControl } from '../headers.ts';
import type { Context } from '../router.ts';
import type { StaticFile } from '../static-files.ts';
import { hasCurrentCopy } from '../tags.ts';

/** Serves scripts, styles, the data and the files in public/. */
export function staticFile(file: StaticFile, { request }: Context): Response {
  const headers = {
    ETag: `"${file.hash}"`,
    'Cache-Control': file.hashedPath ? cacheControl.forever : cacheControl.revalidate,
  };
  if (hasCurrentCopy(request, file.hash)) return new Response(null, { status: 304, headers });
  return new Response(file.body, { headers: { ...headers, 'Content-Type': file.type } });
}
