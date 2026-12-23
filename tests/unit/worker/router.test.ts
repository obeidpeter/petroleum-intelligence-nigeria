import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorker, type Env } from '../../../src/worker/router.ts';
import { makeDataset } from '../../fixtures/data.ts';

const image = new Uint8Array([0, 255, 128]);
const worker = createWorker({
  dataset: makeDataset(),
  files: {
    '/': { type: 'text/html; charset=UTF-8', hash: 'a', body: '<p>₦</p>' },
    '/404.html': { type: 'text/html; charset=UTF-8', hash: 'c', body: '<h1>Not found</h1>' },
    '/image.png': { type: 'image/png', hash: 'b', body: image },
  },
});
const send = (path: string, init?: RequestInit, env?: Env) =>
  worker.fetch(new Request('https://site.example' + path, init), env);
const ask = (body: string, type = 'application/json') =>
  send('/api/ask', { method: 'POST', headers: { 'content-type': type }, body });

test('text and binary files are served unchanged', async () => {
  for (const path of ['/', '/index.html', '/?x=1']) {
    const page = await send(path);
    assert.equal(page.headers.get('content-type'), 'text/html; charset=UTF-8');
    assert.equal(await page.text(), '<p>₦</p>');
  }
  // Twice, because the bytes are decoded once and shared by every response.
  for (let time = 0; time < 2; time++)
    assert.deepEqual(new Uint8Array(await (await send('/image.png')).arrayBuffer()), image);
});

test('HEAD answers like GET without the content', async () => {
  for (const path of ['/', '/image.png', '/data/public.json', '/api/permissions', '/nope']) {
    const [get, head] = [await send(path), await send(path, { method: 'HEAD' })];
    assert.equal(head.status, get.status, path);
    assert.deepEqual([...head.headers], [...get.headers], path);
    assert.equal(await head.text(), '', path);
  }
});

test('a known address refuses other methods and lists the ones it has', async () => {
  const allowed = {
    '/': 'GET, HEAD, OPTIONS',
    '/image.png': 'GET, HEAD, OPTIONS',
    '/data/public.json': 'GET, HEAD, OPTIONS',
    '/api/permissions': 'GET, HEAD, OPTIONS',
    '/api/ask': 'POST, OPTIONS',
  };
  for (const [path, allow] of Object.entries(allowed)) {
    // "constructor" is a valid method name that every object has as a property.
    for (const method of [
      'PUT',
      'DELETE',
      'PATCH',
      'constructor',
      path === '/api/ask' ? 'GET' : 'POST',
    ]) {
      const response = await send(path, { method });
      assert.equal(response.status, 405, `${method} ${path}`);
      assert.equal(response.headers.get('allow'), allow, path);
      assert.match(((await response.json()) as { error: string }).error, /method/);
    }
  }
  assert.equal((await send('/api/ask', { method: 'HEAD' })).status, 405);
});

test('OPTIONS lists the methods and allows no other site', async () => {
  const headers = { origin: 'https://other.example', 'access-control-request-method': 'POST' };
  const response = await send('/api/ask', { method: 'OPTIONS', headers });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('allow'), 'POST, OPTIONS');
  assert.equal(await response.text(), '');
  const names = [...response.headers.keys()];
  assert.deepEqual(
    names.filter((name) => name.startsWith('access-control')),
    [],
  );
});

test('an unknown address gives a page to visitors and JSON to programs', async () => {
  for (const path of [
    '/nope',
    '/atlas/lagos',
    '/old.html',
    '/constructor',
    '/__proto__',
    '/404.html',
  ]) {
    const response = await send(path);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get('content-type'), 'text/html; charset=UTF-8', path);
    assert.equal(await response.text(), '<h1>Not found</h1>', path);
  }
  for (const path of [
    '/api',
    '/api/nope',
    '/data/',
    '/data/nope.json',
    '/assets/app-00000000.js',
    '/favicon.ico',
    '/.well-known/security.txt',
    '/.env',
  ]) {
    const response = await send(path);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get('content-type'), 'application/json', path);
    assert.ok(((await response.json()) as { error: string }).error, path);
  }
});

test('a failure gives an id to the visitor and one log line without the question', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const secret = 'secret oil production';
  const broken = createWorker({
    files: {},
    dataset: new Proxy(makeDataset(), {
      get() {
        throw new TypeError(`Cannot read ${secret}\n    at ${secret} (secret:1:1)`);
      },
    }),
  });
  const response = await broken.fetch(
    new Request('https://site.example/api/ask?address=secret', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'oai-authenticated-user-id': 'ada',
        'cf-connecting-ip': '192.0.2.7',
      },
      body: JSON.stringify({ question: secret }),
    }),
  );
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.ok(response.headers.get('content-security-policy'));
  const body = (await response.json()) as { error: string; requestId: string };
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(body, {
    error: `Something went wrong on the server. Request id: ${body.requestId}`,
    requestId: body.requestId,
  });

  assert.equal(log.mock.callCount(), 1);
  const line = String(log.mock.calls[0]?.arguments[0]);
  assert.doesNotMatch(line, /\n|secret|oil|ada|192\.0/);
  const { places, ...rest } = JSON.parse(line) as { places: string[] };
  assert.deepEqual(rest, {
    event: 'request-failed',
    requestId: body.requestId,
    method: 'POST',
    route: '/api/ask',
    error: 'TypeError',
  });
  assert.match(places.join(), /^\S.* \d+:\d+/);
});

test('a value that is not an error is reported too', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const broken = createWorker({
    dataset: makeDataset(),
    files: {
      get '/'(): never {
        throw 'secret';
      },
    },
  });
  assert.equal((await broken.fetch(new Request('https://site.example/'))).status, 500);
  assert.match(String(log.mock.calls[0]?.arguments[0]), /"route":"none","error":"string"/);
});

test('every response has the security headers', async () => {
  const responses = {
    page: await send('/'),
    file: await send('/image.png'),
    data: await send('/data/public.json'),
    api: await send('/api/permissions'),
    forbidden: await send('/api/restricted-check'),
    'not found': await send('/nope'),
    'wrong method': await send('/', { method: 'POST' }),
    options: await send('/', { method: 'OPTIONS' }),
    head: await send('/', { method: 'HEAD' }),
  };
  for (const [name, { headers }] of Object.entries(responses)) {
    const policy = headers.get('content-security-policy') ?? '';
    assert.doesNotMatch(policy, /unsafe|\*|https?:/, name);
    assert.deepEqual(
      policy.split('; '),
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ],
      name,
    );
    assert.equal(headers.get('strict-transport-security'), 'max-age=31536000', name);
    assert.equal(headers.get('x-content-type-options'), 'nosniff', name);
    assert.equal(headers.get('referrer-policy'), 'strict-origin-when-cross-origin', name);
    assert.match(headers.get('permissions-policy') ?? '', /camera=\(\)/, name);
    assert.equal(headers.get('cross-origin-opener-policy'), 'same-origin', name);
    assert.equal(headers.get('cross-origin-resource-policy'), 'same-origin', name);
  }
});

test('a question that cannot be used is refused with a reason', async () => {
  assert.equal((await ask('{"question":"oil"}', 'text/plain')).status, 415);
  assert.equal((await ask('{"question":"oil"}'.padEnd(3001))).status, 413);
  for (const body of ['', 'null', '{oil}', '{}', '{"question":7}', '{"question":"  "}'])
    assert.equal((await ask(body)).status, 400, body);
  assert.equal((await ask(JSON.stringify({ question: 'x'.repeat(421) }))).status, 400);
  assert.equal((await ask(JSON.stringify({ question: 'x'.repeat(420) }))).status, 200);
});

test('nobody is a reviewer unless the setting names them', async () => {
  const headers = { 'oai-authenticated-user-id': 'ada' };
  const status = async (env?: Env, init: RequestInit = { headers }) =>
    (await send('/api/restricted-check', init, env)).status;
  assert.equal(await status(), 403);
  assert.equal(await status({ REVIEWER_USER_IDS: '' }), 403);
  assert.equal(await status({ REVIEWER_USER_IDS: 'grace' }), 403);
  assert.equal(await status({ REVIEWER_USER_IDS: 'grace, ada' }, {}), 403);
  assert.equal(await status({ REVIEWER_USER_IDS: 'grace, ada' }), 200);
});

test('the assistant shows the reviewer record to a reviewer only', async () => {
  const answer = async (id: string) => {
    const response = await send(
      '/api/ask',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'oai-authenticated-user-id': id },
        body: '{"question":"Show the restricted fixture"}',
      },
      { REVIEWER_USER_IDS: 'ada' },
    );
    return response.text();
  };
  assert.match(await answer('ada'), /QA-FIXTURE-047/);
  assert.match(await answer('grace'), /Reviewer permission required/);
  assert.doesNotMatch(await answer('grace'), /QA-FIXTURE-047/);
});
