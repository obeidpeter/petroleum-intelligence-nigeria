import { html, json, isMachineFolder, isOpened } from '../respond.ts';
import type { Handler } from '../router.ts';

/** A file that is not a page, such as /favicon.ico. */
const otherFile = /\.(?!html?$)[^./]+$/i;

/** Answers an address that no page, record, file or route has. */
export const notFound: Handler = ({ request, url, data, pages, client, now }) => {
  // "/v1.2" is a mistyped page when a person opens it, and a file when anything else asks for it.
  const forProgram =
    isMachineFolder(url.pathname) || (otherFile.test(url.pathname) && !isOpened(request));
  if (forProgram) return json({ error: 'There is nothing at this address.' }, 404);
  // The answer to HEAD has no content, so none is written.
  if (request.method === 'HEAD') return html('', 404);
  return html(pages.renderNotFound(url, data, now(), { files: client }), 404);
};
