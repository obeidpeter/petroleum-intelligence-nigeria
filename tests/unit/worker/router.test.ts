import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { makeDataset } from '../../fixtures/data.ts';
import { makeWorker, pages } from '../../fixtures/worker.ts';

const image = new Uint8Array([0, 255, 128]);
const worker = makeWorker({
  files: {
    '/data/public.json': {
      type: 'application/json; charset=UTF-8',
      hash: 'd',
      size: 2,
      body: '{}',
    },
    '/image.png': { type: 'image/png', hash: 'b', size: image.length, body: image },
  },
});
const asPerson = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };
const send = (path: string, init?: RequestInit) =>
  worker.fetch(new Request('https://site.example' + path, init));

test('a page is written for its address and the time of the request', async () => {
  for (const path of ['/', '/term/a', '/?x=1']) {
    const response = await send(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/html; charset=UTF-8');
    const [name] = path.split('?');
    assert.equal(await response.text(), `<h1>₦ ${name} 2025-04-02T10:00:00.000Z </h1>`);
  }
});

test('another spelling of an address leads to the right one, and keeps the method', async () => {
  for (const [path, init, target] of [
    ['/Term/A?x=1', {}, '/term/a?x=1'],
    ['/Term/A', { method: 'HEAD' }, '/term/a'],
    ['/Form', sentForm('q=1'), '/form'],
  ] as const) {
    const response = await send(path, init);
    // 308 and not 301, with which a browser would drop the form.
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), target);
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    assert.equal(await response.text(), '');
  }
  const moved = await send('/term/moved');
  assert.equal(moved.status, 303);
  assert.equal(moved.headers.get('location'), '/');
});

const sentForm = (body: string, type = 'application/x-www-form-urlencoded'): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': type, ...asPerson },
  body,
});

test('a page that accepts a form reads it from the body and is kept for its reader only', async () => {
  const response = await send('/form', sentForm('q=Bonny+%26+Forcados'));
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Bonny & Forcados/);
  // With "no-store" the Back button shows an error of the browser in place of the answer.
  assert.equal(response.headers.get('cache-control'), 'private, no-cache');
  assert.equal(response.headers.get('etag'), null);
});

test('a form in another form, or one that is too long, is refused with a page', async () => {
  for (const [init, status] of [
    [sentForm('{}', 'application/json'), 415],
    [sentForm('q=1', 'text/plain; note=application/x-www-form-urlencoded'), 415],
    [sentForm('q=1', 'multipart/form-data; boundary=x'), 415],
    [sentForm(`q=${'a'.repeat(8000)}`), 413],
    [sentForm('q=1'), 200],
    // The longest question, with every letter written as nine.
    [sentForm(`q=${'%E2%82%A6'.repeat(420)}`), 200],
  ] as const) {
    const response = await send('/form', init);
    assert.equal(response.status, status);
    assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
  }
  // Someone who sends a form to a page without one.
  const response = await send('/', sentForm('q=1'));
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET, HEAD, OPTIONS');
  assert.match(await response.text(), /Problem/);
});

test('HEAD says that a page fails', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { fetch } = makeWorker({
    pages: { ...pages, renderPage: () => ({ kind: 'page', html: () => assert.fail('No page') }) },
  });
  for (const method of ['GET', 'HEAD'])
    assert.equal((await fetch(new Request('https://site.example/', { method }))).status, 500);
});

test('an address that is too long is refused before anything reads it', async () => {
  const never = () => assert.fail('The address was read');
  const { fetch } = makeWorker({
    pages: { ...pages, findPage: never, renderPage: never, findEntries: never },
  });
  const words = '&category=gas'.repeat(100_000);
  for (const path of ['/?', '/term/', '/api/find?q=', '/data/public.json?']) {
    const url = `https://site.example${path}${words}`;
    const page = await fetch(new Request(url, { headers: asPerson }));
    assert.equal(page.status, 414, path);
    assert.ok((await page.text()).length < 1000, path);
  }
  // One sign more or less decides.
  const start = 'https://site.example/?q=';
  const long = (length: number) => start + 'a'.repeat(length - start.length);
  assert.equal((await fetch(new Request(long(4001)))).status, 414);
  assert.equal((await send(long(4000).replace('https://site.example', ''))).status, 200);
  // The longest one that a reader can make: every letter of a long question written as nine signs.
  assert.equal((await send(`/?q=${encodeURIComponent('\u20a6'.repeat(300))}`)).status, 200);
});

test('text and binary files are served unchanged', async () => {
  assert.equal(await (await send('/data/public.json')).text(), '{}');
  // Twice, because the bytes are decoded once and shared by every response.
  for (let time = 0; time < 2; time++)
    assert.deepEqual(new Uint8Array(await (await send('/image.png')).arrayBuffer()), image);
});

test('HEAD answers like GET without the content', async () => {
  for (const path of [
    '/',
    '/image.png',
    '/data/public.json',
    '/api/permissions',
    '/feed.xml',
    '/sitemap.xml',
    '/term/nope',
    '/nope',
  ]) {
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
    '/feed.xml': 'GET, HEAD, OPTIONS',
    '/sitemap.xml': 'GET, HEAD, OPTIONS',
    '/api/find': 'GET, HEAD, OPTIONS',
    '/api/series.csv': 'GET, HEAD, OPTIONS',
    '/term/a': 'GET, HEAD, OPTIONS',
    '/form': 'GET, HEAD, POST, OPTIONS',
    '/api/ask': 'POST, OPTIONS',
  };
  for (const [path, allow] of Object.entries(allowed)) {
    // "constructor" is a valid method name that every object has as a property.
    for (const method of [
      'PUT',
      'DELETE',
      'PATCH',
      'constructor',
      ...(path === '/form' ? [] : [path === '/api/ask' ? 'GET' : 'POST']),
    ]) {
      const response = await send(path, { method });
      assert.equal(response.status, 405, `${method} ${path}`);
      assert.equal(response.headers.get('allow'), allow, path);
      assert.match(((await response.json()) as { error: string }).error, /method/);
    }
  }
  assert.equal((await send('/api/ask', { method: 'HEAD' })).status, 405);
});

test('series export validates parameters and serves uncached CSV with security headers', async () => {
  const ok = await send('/api/series.csv?s=combined&from=2026-01&to=2026-02');
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.match(ok.headers.get('content-type') ?? '', /^text\/csv/i);
  assert.equal(
    ok.headers.get('content-disposition'),
    'attachment; filename="combined-2026-01-2026-02.csv"',
  );
  assert.ok(ok.headers.get('content-security-policy'));
  assert.match(await ok.text(), /"combined","[^"]+","2026-01"/);

  for (const bad of [
    '/api/series.csv',
    '/api/series.csv?s=combined&from=2026-03&to=2026-01',
    '/api/series.csv?s=combined&from=1990-01&to=2026-01',
    '/api/series.csv?s=combined&from=2026-01&to=2026-02&role=reviewer',
  ])
    assert.equal((await send(bad)).status, 400, bad);
  assert.equal((await send('/api/series.csv?s=unknown&from=2026-01&to=2026-02')).status, 404);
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
    '/term/nope',
    '/atlas/lagos',
    '/old.html',
    '/INDEX.HTML',
    '/about.htm',
    '/apiary',
    '/constructor',
    '/__proto__',
    '/%',
    '//other.example/',
    // The pages of the facilities are in the folder of the scripts.
    '/assets/nope',
    '/assets/nope/more',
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
    const accept = mode === 'navigate' ? asPerson.accept : '*/*';
    const response = await send(path, { headers: { 'sec-fetch-mode': mode, accept } });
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
    dataCheckedOn: makeDataset().checkedOn,
  });
});

/** A worker whose pages fail with this error. */
const failing = (error: unknown, changes: Partial<typeof pages> = {}) =>
  makeWorker({
    pages: {
      ...pages,
      renderPage() {
        throw error;
      },
      ...changes,
    },
  });

test('a failure gives an id to the visitor and one log line without the question', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const secret = 'secret oil production';
  const broken = failing(new TypeError(`Cannot read ${secret}\n    at ${secret} (secret:1:1)`));
  const response = await broken.fetch(
    new Request('https://site.example/form?address=secret', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'oai-authenticated-user-id': 'ada',
        'cf-connecting-ip': '192.0.2.7',
      },
      body: new URLSearchParams({ question: secret }),
    }),
  );
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.ok(response.headers.get('content-security-policy'));
  const body = (await response.json()) as { error: string; requestId: string };
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(body, {
    error: 'Something went wrong on the server. Try again in a few minutes.',
    requestId: body.requestId,
  });

  assert.equal(log.mock.callCount(), 1);
  const line = String(log.mock.calls[0]?.arguments[0]);
  // The id is made by chance, and now and then its letters spell "ada".
  assert.doesNotMatch(line.replace(body.requestId, ''), /\n|secret|oil|ada|192\.0/);
  const { places, ...rest } = JSON.parse(line) as { places: string[] };
  assert.deepEqual(rest, {
    event: 'request-failed',
    requestId: body.requestId,
    method: 'POST',
    route: '/form',
    error: 'TypeError',
  });
  assert.match(places.join(), /^\S.* \d+:\d+/);
});

test('a page that fails gives people a page with the id, and programs JSON', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const open = (broken: ReturnType<typeof makeWorker>, headers: Record<string, string>) =>
    broken.fetch(new Request('https://site.example/term/private', { headers }));
  const loggedId = () =>
    (JSON.parse(String(log.mock.calls.at(-1)?.arguments[0])) as { requestId: string }).requestId;

  for (const headers of [asPerson, { ...asPerson, 'sec-fetch-mode': 'navigate' }]) {
    const response = await open(failing(new Error()), headers);
    assert.equal(response.status, 500);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
    assert.ok((await response.text()).endsWith(` ${loggedId()}`));
  }
  for (const headers of [{}, { accept: '*/*' }, { ...asPerson, 'sec-fetch-mode': 'cors' }]) {
    const response = await open(failing(new Error()), headers as Record<string, string>);
    assert.equal(response.status, 500);
    assert.equal(((await response.json()) as { requestId: string }).requestId, loggedId());
  }
  // The page for errors can fail as well. The reader still gets words and the id.
  const renderProblem = () => {
    throw new Error();
  };
  const response = await open(failing(new Error(), { renderProblem }), asPerson);
  assert.equal(response.status, 500);
  assert.match(response.headers.get('content-type') ?? '', /^text\/plain/);
  assert.ok((await response.text()).endsWith(loggedId()));
});

test('a value that is not an error is reported too', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  assert.equal((await failing('secret').fetch(new Request('https://site.example/'))).status, 500);
  assert.match(String(log.mock.calls[0]?.arguments[0]), /"route":"\/","error":"string"/);
});

/** The log line for an error that is thrown while writing a page. */
async function logged(t: TestContext, error: unknown) {
  const log = t.mock.method(console, 'error', () => {});
  const response = await failing(error).fetch(
    new Request('https://site.example/term/private-words?q=private'),
  );
  assert.equal(response.status, 500);
  assert.ok(response.headers.get('content-security-policy'));
  assert.equal(log.mock.callCount(), 1);
  const line = String(log.mock.calls[0]?.arguments[0]);
  log.mock.restore();
  assert.doesNotMatch(line, /private/);
  return JSON.parse(line) as { route: string; error: string; places: string[] };
}

test('the log names the kind of page and never the address', async (t) => {
  const { route, places } = await logged(t, new Error('broken'));
  assert.equal(route, '/term/:id');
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

test('the work for later requests is done once, after the first response', async () => {
  const done: string[] = [];
  const kept: Promise<unknown>[] = [];
  const asked = makeWorker({ warmUp: (now) => done.push(now.toISOString()) });
  const host = { waitUntil: (work: Promise<unknown>) => void kept.push(work) };
  const open = (lifetime?: typeof host) =>
    asked.fetch(new Request('https://site.example/healthz'), null, lifetime);
  // A server that cannot wait for it does not start it.
  await open();
  assert.equal(kept.length, 0);
  assert.equal((await open(host)).status, 200);
  assert.deepEqual(done, []);
  await Promise.all(kept);
  assert.deepEqual(done, ['2025-04-02T10:00:00.000Z']);
  await open(host);
  assert.equal(kept.length, 1);
});

test('every response has the security headers', async () => {
  const responses = {
    page: await send('/'),
    file: await send('/image.png'),
    data: await send('/data/public.json'),
    feed: await send('/feed.xml'),
    sitemap: await send('/sitemap.xml'),
    redirect: await send('/Term/A'),
    form: await send('/form', sentForm('q=1')),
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
    assert.equal(headers.get('x-robots-tag'), 'noindex', name);
  }
});
