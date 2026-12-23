import { cacheControl } from '../headers.ts';
import type { Context } from '../router.ts';
import type { StaticFile } from '../static-files.ts';

/** The name the build gives to scripts and styles. A file with other content has another name. */
const hashedName = /^\/assets\/.+-[A-Z0-9]{8}\.\w+$/;

/** Serves the page, its assets, the data and the files in public/. */
export function staticFile(file: StaticFile, { path, request }: Context): Response {
  const headers = {
    ETag: `"${file.hash}"`,
    'Cache-Control': hashedName.test(path)
      ? cacheControl.forever
      : file.type.startsWith('text/html')
        ? cacheControl.page
        : cacheControl.revalidate,
  };
  if (hasCurrentCopy(request.headers.get('if-none-match'), file.hash))
    return new Response(null, { status: 304, headers });
  return new Response(file.body, { headers: { ...headers, 'Content-Type': file.type } });
}

/**
 * True when If-None-Match names this content: "*", or a list of tags. A tag may have become weak
 * (W/"...") on its way, because the host may compress the file. It still names the same content.
 */
function hasCurrentCopy(header: string | null, hash: string): boolean {
  if (!header) return false;
  if (header.trim() === '*') return true;
  return [...header.matchAll(/(?:W\/)?"([^"]*)"/g)].some(([, tag]) => tag === hash);
}
