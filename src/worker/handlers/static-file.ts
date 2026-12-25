import { cacheControl } from '../headers.ts';
import { inflateBase64 } from '../inflate.ts';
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
  const contentHeaders = { ...headers, 'Content-Type': file.type };
  if (request.method === 'HEAD') return new Response(null, { headers: contentHeaders });
  const body =
    file.deflated && typeof file.body === 'string'
      ? inflateBase64(file.body, file.size)
      : file.body;
  return new Response(body, { headers: contentHeaders });
}
