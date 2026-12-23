import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createWorker } from '../../../src/worker/router.ts';
import { makeSiteData } from '../../fixtures/data.ts';

const image = new Uint8Array([0, 255, 128]);
const worker = createWorker({
  dataset: makeSiteData(),
  version: 'test',
  files: {
    '/': { type: 'text/html; charset=UTF-8', hash: 'a', body: '<p>₦</p>' },
    '/data/public.json': { type: 'application/json; charset=UTF-8', hash: 'd', body: '{}' },
    '/404.html': { type: 'text/html; charset=UTF-8', hash: 'c', body: '<h1>Not found</h1>' },
    '/image.png': { type: 'image/png', hash: 'b', body: image },
  },
});
const send = (path: string, init?: RequestInit) =>
  worker.fetch(new Request('https://site.example' + path, init));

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
    '/healthz': 'GET, HEAD, OPTIONS',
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
    '/INDEX.HTML',
    '/about.htm',
    '/apiary',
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
    '/API/nope',
    '/api%2Fnope',
    '//api/ask',
    '/data/',
    '/data/nope.json',
    '/assets/app-00000000.js',
    '/favicon.ico',
    '/.well-known/security.txt',
    '/.well-known/openid-configuration',
    '/.env',
  ]) {
    const response = await send(path);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get('content-type'), 'application/json', path);
    assert.ok(((await response.json()) as { error: string }).error, path);
  }
});

test('a person who opens an address with a dot in it gets the page', async () => {
  const type = async (path: string, mode: string) => {
    const response = await send(path, { headers: { 'sec-fetch-mode': mode } });
    assert.equal(response.status, 404, path);
    return response.headers.get('content-type');
  };
  for (const path of ['/index.php', '/v1.2', '/favicon.ico']) {
    assert.equal(await type(path, 'navigate'), 'text/html; charset=UTF-8', path);
    for (const mode of ['no-cors', 'cors', 'same-origin'])
      assert.equal(await type(path, mode), 'application/json', `${mode} ${path}`);
  }
  for (const path of ['/api/nope', '/data/nope.json', '/assets/app.js', '/.well-known/nope'])
    assert.equal(await type(path, 'navigate'), 'application/json', path);
});

test('the health check names the build and the day the data was checked', async () => {
  const response = await send('/healthz');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    status: 'ok',
    version: 'test',
    dataCheckedOn: makeSiteData().site.checkedOn,
  });
});

test('a failure gives an id to the visitor and one log line without the question', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const secret = 'secret oil production';
  const broken = createWorker({
    files: {},
    version: 'test',
    dataset: new Proxy(makeSiteData(), {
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
    dataset: makeSiteData(),
    version: 'test',
    files: {
      get '/'(): never {
        throw 'secret';
      },
    },
  });
  assert.equal((await broken.fetch(new Request('https://site.example/'))).status, 500);
  assert.match(String(log.mock.calls[0]?.arguments[0]), /"route":"none","error":"string"/);
});

/** The log line for an error that is thrown while answering an unknown address. */
async function logged(t: TestContext, error: unknown) {
  const log = t.mock.method(console, 'error', () => {});
  const broken = createWorker({
    dataset: makeSiteData(),
    version: 'test',
    files: {
      get '/404.html'(): never {
        throw error;
      },
    },
  });
  const response = await broken.fetch(new Request('https://site.example/private-words?q=private'));
  assert.equal(response.status, 500);
  assert.ok(response.headers.get('content-security-policy'));
  assert.equal(log.mock.callCount(), 1);
  const line = String(log.mock.calls[0]?.arguments[0]);
  log.mock.restore();
  assert.doesNotMatch(line, /private/);
  return JSON.parse(line) as { route: string; error: string; places: string[] };
}

test('an unknown address is not written to the log', async (t) => {
  const { route, places } = await logged(t, new Error('broken'));
  assert.equal(route, 'none');
  assert.ok(places.length);
});

test('an error with unusual fields is still answered and logged', async (t) => {
  for (const fields of [{ stack: null }, { stack: 7 }, { stack: undefined }, { message: null }]) {
    const error = new TypeError('private');
    assert.ok(error.stack); // Written now, with the message.
    const { error: name, places } = await logged(t, Object.assign(error, fields));
    assert.deepEqual({ name, places }, { name: 'TypeError', places: [] });
  }
  // The stack is written when it is first read, and that fails for a name that is not text.
  const nameless = Object.assign(new Error('private'), { name: Object.create(null) as unknown });
  const { error: name, places } = await logged(t, nameless);
  assert.deepEqual({ name, places }, { name: 'Error', places: [] });
});

test('a message that was replaced stays out of the log', async (t) => {
  for (const message of ['new', '', 'words']) {
    const error = new Error('private words\n    at private words (private:1:1)');
    // Reading the stack writes it, with the message of this moment.
    assert.match(error.stack ?? '', /private:1:1/);
    error.message = message;
    assert.deepEqual((await logged(t, error)).places, [], message);
  }
});

test('an error without a message still has its places in the log', async (t) => {
  assert.ok((await logged(t, new Error())).places.length);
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
    'not modified': await send('/', { headers: { 'if-none-match': '*' } }),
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
