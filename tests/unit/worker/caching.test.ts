import assert from 'node:assert/strict';
import test from 'node:test';
import { makeWorker, pages } from '../../fixtures/worker.ts';

const text = (type: string, hash: string) => ({
  type: `${type}; charset=UTF-8`,
  hash,
  size: hash.length,
  body: hash,
});
// Named as the build would, but without its mark. A date is enough to look like a hash.
const lookalike = '/assets/map-20261223.svg';
const worker = makeWorker({
  files: {
    '/assets/app-ABCD2345.js': { ...text('text/javascript', 'script-hash'), hashedPath: true },
    [lookalike]: text('image/svg+xml', 'map-hash'),
    '/data/public.json': text('application/json', 'data-hash'),
    '/robots.txt': text('text/plain', 'robots-hash'),
  },
});
const get = (path: string, tags?: string, method = 'GET') =>
  worker.fetch(
    new Request('https://site.example' + path, {
      method,
      headers: tags === undefined ? {} : { 'if-none-match': tags },
    }),
  );
const revalidate = 'private, max-age=0, must-revalidate';
const files = {
  '/assets/app-ABCD2345.js': ['script-hash', 'public, max-age=31536000, immutable'],
  [lookalike]: ['map-hash', revalidate],
  '/data/public.json': ['data-hash', revalidate],
  '/robots.txt': ['robots-hash', revalidate],
} as const;

test('each kind of file has its own caching rule and a tag for its content', async () => {
  for (const [path, [hash, rule]] of Object.entries(files)) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('cache-control'), rule, path);
    assert.equal(response.headers.get('etag'), `"${hash}"`, path);
  }
});

test('a current copy is confirmed without sending the file again', async () => {
  for (const [path, [hash, rule]] of Object.entries(files))
    for (const method of ['GET', 'HEAD']) {
      const response = await get(path, `"${hash}"`, method);
      assert.equal(response.status, 304, path);
      assert.equal(await response.text(), '', path);
      assert.equal(response.headers.get('etag'), `"${hash}"`, path);
      assert.equal(response.headers.get('cache-control'), rule, path);
      assert.equal(response.headers.get('content-type'), null, path);
      assert.ok(response.headers.get('content-security-policy'), path);
    }
});

test('a page has a tag for the build, the day in Lagos and the address', async () => {
  const at = async (path: string, now: string, version = 'test') => {
    const { fetch } = makeWorker({ version, now: () => new Date(now) });
    const response = await fetch(new Request(`https://site.example${path}`));
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    return response.headers.get('etag') ?? '';
  };
  const morning = await at('/term/a', '2025-04-02T06:00:00Z');
  assert.match(morning, /^"test-2025-04-02-[0-9a-f]{16}"$/);
  assert.equal(await at('/term/a', '2025-04-02T22:59:59Z'), morning);
  // Midnight in Lagos, an hour before midnight in Greenwich.
  assert.match(await at('/term/a', '2025-04-02T23:00:00Z'), /^"test-2025-04-03-/);
  for (const other of [
    at('/term/b', '2025-04-02T06:00:00Z'),
    at('/term/a?x=1', '2025-04-02T06:00:00Z'),
    at('/term/a', '2025-04-02T06:00:00Z', 'newer'),
  ])
    assert.notEqual(await other, morning);
});

test('a current page is confirmed before anything is written', async () => {
  const tag = (await get('/term/a')).headers.get('etag') ?? '';
  const { fetch } = makeWorker({
    pages: {
      ...pages,
      renderPage: () => ({ kind: 'page', html: () => assert.fail('The page was written') }),
    },
  });
  for (const tags of [tag, `W/${tag}`, '*', `"old", ${tag}`])
    for (const method of ['GET', 'HEAD']) {
      const headers = { 'if-none-match': tags };
      const response = await fetch(new Request('https://site.example/term/a', { method, headers }));
      assert.equal(response.status, 304, tags);
      assert.equal(response.headers.get('etag'), tag);
      assert.equal(response.headers.get('cache-control'), 'no-cache');
      assert.equal(await response.text(), '');
    }
});

test('If-None-Match may be a list, a weak tag or a star', async () => {
  for (const tags of [
    '*',
    ' * ',
    'W/"data-hash"',
    '"old", "data-hash"',
    '"old","older",W/"data-hash"',
    '"with, comma", "data-hash"',
  ])
    assert.equal((await get('/data/public.json', tags)).status, 304, tags);
  for (const tags of [
    '',
    '"old"',
    'W/"old", "older"',
    'data-hash',
    '"data-hash',
    '"*"',
    '"DATA-HASH"',
  ])
    assert.equal((await get('/data/public.json', tags)).status, 200, tags);
});

test('answers of the API and errors are never kept', async () => {
  for (const path of [
    '/api/permissions',
    '/api/restricted-check',
    '/api/nope',
    '/nope',
    '/term/nope',
    '/data/nope.json',
  ]) {
    const response = await get(path, '*');
    assert.notEqual(response.status, 304, path);
    assert.equal(response.headers.get('cache-control'), 'no-store', path);
    assert.equal(response.headers.get('etag'), null, path);
  }
  for (const method of ['POST', 'OPTIONS'])
    assert.equal((await get('/', '*', method)).headers.get('cache-control'), 'no-store', method);
});
