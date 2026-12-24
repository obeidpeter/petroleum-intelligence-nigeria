import { linkAddress } from '../../shared/links.ts';
import { cacheControl } from '../headers.ts';
import type { Handler } from '../router.ts';
import { hasCurrentCopy, hashOf } from '../tags.ts';

const name = 'Petroleum Intelligence Nigeria';

/** What changed on the site, as an Atom feed. The newest change comes first. */
export const feed: Handler = async ({ request, url: { origin }, data, version }) => {
  const tag = `${version}-${await hashOf(origin)}`;
  const headers = { ETag: `"${tag}"`, 'Cache-Control': cacheControl.revalidate };
  if (hasCurrentCopy(request, tag)) return new Response(null, { status: 304, headers });

  const { changes, site } = data;
  const absolute = (link: string) => escape(origin + linkAddress(link));
  const page = absolute('changes');
  const entries = changes.map(
    ({ id, date, kind, title, text, links = [] }) => `  <entry>
    <id>${page}#${id}</id>
    <title>${escape(title)}</title>
    <updated>${atMidnight(date)}</updated>
    <category term="${escape(kind)}"/>
    <link rel="alternate" href="${page}#${id}"/>
${links.map((link) => `    <link rel="related" href="${absolute(link)}"/>\n`).join('')}    <summary>${escape(text)}</summary>
  </entry>
`,
  );
  const body = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en-NG">
  <id>${escape(origin)}/feed.xml</id>
  <title>${name}: what changed</title>
  <subtitle>New figures, corrections and new content. An independent reference and no official publication.</subtitle>
  <updated>${atMidnight(changes[0]?.date ?? site.checkedOn)}</updated>
  <author><name>${name}</name></author>
  <link rel="self" type="application/atom+xml" href="${escape(origin)}/feed.xml"/>
  <link rel="alternate" type="text/html" href="${page}"/>
${entries.join('')}</feed>
`;
  return new Response(body, {
    headers: { ...headers, 'Content-Type': 'application/atom+xml; charset=UTF-8' },
  });
};

/** The changes have a date and no time. The day starts at midnight in Lagos. */
const atMidnight = (date: string) => `${date}T00:00:00+01:00`;

const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => escapes[sign] ?? sign);
