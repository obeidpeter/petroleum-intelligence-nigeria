import { cacheControl } from '../headers.ts';
import type { Handler } from '../router.ts';
import { hasCurrentCopy, hashOf } from '../tags.ts';

/** Every public page address of this site, as a Sitemaps 0.9 XML document. */
export const sitemap: Handler = async ({ request, url: { origin }, data, pages, version }) => {
  const tag = `${version}-${await hashOf(origin)}`;
  const headers = { ETag: `"${tag}"`, 'Cache-Control': cacheControl.revalidate };
  if (hasCurrentCopy(request, tag)) return new Response(null, { status: 304, headers });

  const addresses = [...new Set(pages.listPages(data).flatMap(({ addresses: own }) => own))].sort();
  const lastmod = escape(data.site.checkedOn);
  const urls = addresses.map(
    (path) => `  <url><loc>${escape(origin + path)}</loc><lastmod>${lastmod}</lastmod></url>\n`,
  );
  const body = `<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('')}</urlset>
`;
  return new Response(body, {
    headers: { ...headers, 'Content-Type': 'application/xml; charset=UTF-8' },
  });
};

const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => escapes[sign] ?? sign);
