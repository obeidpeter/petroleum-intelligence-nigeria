import { tooLongQuestion } from '../../shared/asking.ts';
import { dateInLagos } from '../../shared/today.ts';
import { answerFor } from '../assistant.ts';
import { cacheControl } from '../headers.ts';
import { readForm } from '../read-body.ts';
import { html } from '../respond.ts';
import type { Handler } from '../router.ts';
import { hasCurrentCopy, hashOf } from '../tags.ts';
import { notFound } from './not-found.ts';

/** Room for the longest question, with every character written as an escape. */
const maxFormBytes = 8000;

/** Answers the address of a page with its HTML. */
export const page: Handler = async (context) => {
  const { request, url, data, pages, client, files, version, now } = context;
  // Every form that a page sends with POST asks a question.
  const form =
    request.method === 'POST' ? await readForm(request, maxFormBytes, tooLongQuestion) : undefined;
  const moment = now();
  const sizeOf = (path: string) => (Object.hasOwn(files, path) ? files[path]?.size : undefined);
  const result = pages.renderPage(url, data, moment, {
    files: client,
    form,
    sizeOf,
    ask: (question) => answerFor(question, context, pages.findPage(url.pathname)?.pattern ?? ''),
  });

  if (result.kind === 'redirect')
    return new Response(null, {
      // 308 keeps the method and the fields of a form. 303 asks for the other page with GET.
      status: result.permanent ? 308 : 303,
      headers: { Location: result.to, 'Cache-Control': cacheControl.page },
    });
  if (result.kind === 'not-found') return notFound(context);
  if (form) return html(result.html(), 200, { 'Cache-Control': cacheControl.sent });

  // Everything that decides what the page says: the build with its data, the day and the address.
  const tag = `${version}-${dateInLagos(moment)}-${await hashOf(url.href)}`;
  const headers = { ETag: `"${tag}"`, 'Cache-Control': cacheControl.page };
  if (hasCurrentCopy(request, tag)) return new Response(null, { status: 304, headers });
  // Written for HEAD as well: only then does a check with HEAD see that a page fails.
  return html(result.html(), 200, headers);
};
