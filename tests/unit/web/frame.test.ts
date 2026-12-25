// What the frame does for every page, with the pages that only test builds have.
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatFileSize } from '../../../src/shared/format.ts';
import { openSite, Page } from './site.ts';

const site = await openSite({ extraPages: 'tests/fixtures/pages', today: '2026-02-03' });
const asPerson = { headers: { accept: 'text/html' } };

test('a page knows its request: the day, the query and the form', async () => {
  const page = await site.open('/workshop?q=SAW&group=machine');
  assert.equal(page.text('h1'), 'Workshop on 2026-02-03');
  assert.equal(page.one('html').attribs['data-today'], '2026-02-03');
  assert.deepEqual(
    page.all('#tools li').map((item) => page.text(item)),
    ['Band saw'],
  );
  assert.equal(page.all('#note').length, 0);
  const sent = await site.open('/workshop', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ note: '<b>₦ & "quotes"</b>' }).toString(),
  });
  assert.equal(sent.text('#note'), 'You wrote: <b>₦ & "quotes"</b>');
  assert.equal(sent.all('#note b').length, 0);
});

test('a page knows the size of a file that it offers', async () => {
  const content = await (await site.fetch('/data/v1/index.json')).arrayBuffer();
  const page = await site.open('/workshop');
  assert.equal(page.text('.downloads-format'), `JSON, ${formatFileSize(content.byteLength)}`);
});

test('one address has one spelling, and never leads to another site', async () => {
  for (const [path, target] of [
    ['/workshop/', '/workshop'],
    ['/Workshop?q=A%20B', '/workshop?q=A%20B'],
    ['//workshop', '/workshop'],
    ['/%77orkshop', '/workshop'],
    ['/workshop%2F', '/workshop'],
    ['/index.html', '/'],
    ['/INDEX.HTML?x=1', '/?x=1'],
    ['//', '/'],
  ] as const) {
    const response = await site.fetch(path);
    assert.equal(response.status, 308, path);
    assert.equal(response.headers.get('location'), target, path);
  }
  for (const path of [
    '//other.example',
    '//other.example/workshop',
    '/\\other.example/',
    '/%5C%5Cother.example',
    '/%2F%2Fother.example%2F',
    '/workshop/..%2F..%2Fother',
    '/workshop/a/b',
    '/%',
    '/%E0%A4%A',
  ]) {
    const { status, headers } = await site.fetch(path);
    assert.equal(status, 404, path);
    assert.equal(headers.get('location'), null, path);
  }
});

test('a page can send the reader on, or say that there is no such record', async () => {
  const moved = await site.fetch('/workshop/moved');
  assert.equal(moved.status, 303);
  assert.equal(moved.headers.get('location'), '/about');
  assert.equal((await site.fetch('/workshop/nope')).status, 404);
});

test('a page that changes the records fails in the tests', async (t) => {
  t.mock.method(console, 'error', () => {});
  assert.equal((await site.fetch('/workshop/careless')).status, 500);
});

test('an address that does not exist gives a page with a way out', async () => {
  for (const path of ['/nope', '/workshop/nope', '/workshop/%3Cscript%3E']) {
    const response = await site.fetch(path, asPerson);
    assert.equal(response.status, 404, path);
    const page = new Page(await response.text());
    assert.equal(page.text('h1'), 'There is no page at this address');
    assert.equal(page.text('title'), 'Page not found');
    assert.equal(page.text('main aside a[href="/"]'), 'Start page');
    assert.equal(page.text('main aside a[href="/glossary"]'), 'Glossary');
    // The search form appears with the search page.
    const canSearch = site.pages.findPage('/search') !== undefined;
    assert.equal(page.all('main form[role="search"]').length, canSearch ? 1 : 0);
    assert.doesNotMatch(page.html.replace(/<main.*?<\/p>/s, ''), /%3Cscript|<script>/);
  }
});

test('an error gives people a page of the site with the id from the log', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const response = await site.fetch('/workshop/broken?x=secret', asPerson);
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const page = new Page(await response.text());
  assert.equal(page.text('h1'), 'This page could not be made');
  const line = String(log.mock.calls[0]?.arguments[0]);
  const { requestId, route } = JSON.parse(line) as Record<string, string>;
  assert.equal(page.text('main code'), requestId);
  assert.equal(route, '/workshop/:id');
  assert.doesNotMatch(line, /secret|cannot be made/);
});

test('the head of a page names the site, the page and its files', async () => {
  const page = await site.open('/about');
  const content = (selector: string) => page.one(selector).attribs['content'];
  assert.equal(content('meta[name="application-name"]'), 'Petroleum Intelligence Nigeria');
  assert.equal(content('meta[property="og:type"]'), 'website');
  assert.equal(content('meta[property="og:title"]'), page.text('title'));
  assert.equal(content('meta[property="og:description"]'), content('meta[name="description"]'));
  assert.equal(page.one('link[type="application/atom+xml"]').attribs['href'], '/feed.xml');
  assert.equal(page.one('html').attribs['lang'], 'en-NG');
  // The first script waits for nothing, and the styles stand before the script of the page.
  const files = page
    .all('head script, head link[rel="stylesheet"]')
    .map(({ attribs }) => attribs['src'] ?? attribs['href']);
  assert.deepEqual(files, [
    '/assets/first-paint-ABCD2345.js',
    '/assets/styles-ABCD2345.css',
    '/assets/about-ABCD2345.css',
    '/assets/app-ABCD2345.js',
  ]);
  // While robots are kept out, no address is named as the main one.
  assert.equal(page.all('link[rel="canonical"], meta[name="robots"]').length, 0);
});

test('the JSON beside an island cannot end its element', async () => {
  const page = await site.open('/faulty');
  const script = page.one('#fragile script');
  assert.match(page.html, /"Still correct \\u003c\/script\\u003e"/);
  assert.deepEqual(JSON.parse(page.text(script) || '{}'), { text: 'Still correct </script>' });
});

test('a notice from the address is text and no HTML', async () => {
  const page = await site.open('/workshop?group=%3Cimg%20src%3Dx%3E');
  assert.match(page.text('h1 + .notice-address'), /asks for the group “<img src=x>”/);
  assert.equal(page.all('main img').length, 0);
});

test('a filtered list says so and offers the way back', async () => {
  const all = await site.open('/workshop');
  assert.equal(all.text('.live-form [role="status"]'), '6 of 6 tools');
  assert.equal(all.all('.live-form a').length, 0);
  const some = await site.open('/workshop?group=hand');
  assert.equal(some.text('.live-form [role="status"]'), '3 of 6 tools');
  assert.equal(some.one('.live-form a').attribs['href'], '/workshop');
  assert.equal(some.one('option[selected]').attribs['value'], 'hand');
  assert.match(some.text('.live-form .print-only'), /^Only: hand\.$/);
});

test('the search joins what every page offers', async () => {
  const find = async (words: string) => {
    const response = await site.fetch(`/api/find?q=${encodeURIComponent(words)}`);
    return (await response.json()) as {
      results: { name: string; href: string }[];
      readAs?: string;
    };
  };
  const { results } = await find('lathe');
  assert.deepEqual(results[0], {
    kind: 'Page',
    name: 'Lathe',
    href: '/about',
    text: 'A lathe </script><b>for tests</b>.',
  });
  assert.deepEqual((await find('chisle')).readAs, 'chisel');
  assert.ok((await find('how to cite')).results.some(({ href }) => href === '/about#about-citing'));
  assert.ok((await find('a')).results.length <= 8);
});
