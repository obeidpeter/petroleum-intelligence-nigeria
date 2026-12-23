import { cacheControl } from '../headers.ts';
import { failure } from '../respond.ts';
import type { Handler } from '../router.ts';
import { notFoundPage } from '../static-files.ts';

/** Folders that only programs ask for, also when the address is written a little wrong. */
const machineFolder = /^\/+(?:api|data|assets|\.well-known)(?:\/|%2f|$)/i;
/** A file that is not a page, such as /favicon.ico. */
const otherFile = /\.(?!html?$)[^./]+$/i;

export const notFound: Handler = ({ request, path, files }) => {
  // Browsers say when a person opens an address. "/v1.2" is then a mistyped page and not a file.
  const opened = request.headers.get('sec-fetch-mode') === 'navigate';
  const forProgram = machineFolder.test(path) || (otherFile.test(path) && !opened);
  const page = forProgram ? undefined : files[notFoundPage];
  if (!page) return failure('There is nothing at this address.', 404);
  return new Response(page.body, {
    status: 404,
    headers: { 'Content-Type': page.type, 'Cache-Control': cacheControl.never },
  });
};
