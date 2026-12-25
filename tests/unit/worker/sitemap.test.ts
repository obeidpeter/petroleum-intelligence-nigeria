import assert from 'node:assert/strict';
import test from 'node:test';
import { makeWorker, pages } from '../../fixtures/worker.ts';

const texts = (xml: string, name: string) =>
  [...xml.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, 'g'))].map(([, text = '']) =>
    text
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&amp;', '&'),
  );

test('the sitemap lists every unique page address in order with its lastmod date', async () => {
  const worker = makeWorker({
    pages: {
      ...pages,
      listPages: () => [{ addresses: ['/term/b', '/'] }, { addresses: ['/', '/term/a&b'] }],
    },
  });
  const response = await worker.fetch(new Request('https://site.example/sitemap.xml'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/xml; charset=UTF-8');
  assert.equal(response.headers.get('cache-control'), 'private, max-age=0, must-revalidate');
  const xml = await response.text();
  assert.match(
    xml,
    /^<\?xml version="1\.0" encoding="utf-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/,
  );
  assert.deepEqual(texts(xml, 'loc'), [
    'https://site.example/',
    'https://site.example/term/a&b',
    'https://site.example/term/b',
  ]);
  assert.deepEqual(texts(xml, 'lastmod'), ['2025-04-02', '2025-04-02', '2025-04-02']);
  assert.doesNotMatch(xml, /&(?!(?:amp|lt|gt|quot);)/);
});

test('a reader with the current sitemap gets 304 without a body', async () => {
  const worker = makeWorker();
  const first = await worker.fetch(new Request('https://site.example/sitemap.xml'));
  const tag = first.headers.get('etag') ?? '';
  assert.ok(tag);
  const again = await worker.fetch(
    new Request('https://site.example/sitemap.xml', { headers: { 'if-none-match': tag } }),
  );
  assert.equal(again.status, 304);
  assert.equal(await again.text(), '');
  // Another origin produces a different ETag because <loc> entries include the origin.
  const other = await worker.fetch(new Request('https://other.example/sitemap.xml'));
  assert.notEqual(other.headers.get('etag'), tag);
});
