import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as sendRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';
import { startDevServer, type WorkerModule } from '../../../scripts/lib/dev-server.ts';

/** Reports what the worker received. */
const echo: WorkerModule = {
  fetch: async (request, env) =>
    Response.json({
      method: request.method,
      identity: request.headers.get('oai-authenticated-user-id'),
      reviewers: env?.REVIEWER_USER_IDS ?? null,
      body: await request.text(),
      ...(new URL(request.url).pathname === '/address' ? { address: request.url } : {}),
    }),
};
async function serve(t: TestContext, worker: () => Promise<WorkerModule>, reviewerId?: string) {
  const server = await startDevServer({ worker, reviewerId, mapsDir: '/nonexistent' }, 0);
  t.after(() => server.close());
  const { address, port } = server.address() as AddressInfo;
  assert.equal(address, '127.0.0.1', 'other computers must not reach the server');
  return `http://127.0.0.1:${port}`;
}
const claim = { 'oai-authenticated-user-id': 'someone', 'OAI-Authenticated-User-Id': 'another' };

test('a client cannot claim an identity', async (t) => {
  const url = await serve(t, async () => echo);
  const response = await fetch(url, { method: 'POST', headers: claim, body: 'oil' });
  assert.deepEqual(await response.json(), {
    method: 'POST',
    identity: null,
    reviewers: null,
    body: 'oil',
  });
});

test('the reviewer setting replaces whatever the client claims', async (t) => {
  const url = await serve(t, async () => echo, 'ada');
  const received = (await (await fetch(url, { headers: claim })).json()) as object;
  assert.deepEqual(received, { method: 'GET', identity: 'ada', reviewers: 'ada', body: '' });
});

test('a failed build answers with an error and not with an old page', async (t) => {
  t.mock.method(console, 'error', () => {});
  const url = await serve(t, () => Promise.reject(new Error('The build failed')));
  assert.equal((await fetch(url)).status, 500);
  assert.equal((await fetch(url + '/__qa/mobile')).status, 200);
});

/** Sends what fetch() refuses to send. */
async function send(url: string, method: string, headers: Record<string, string>, body = '') {
  const request = sendRequest(url, { method, headers });
  request.end(body);
  const [response] = (await once(request, 'response')) as [
    AsyncIterable<Buffer> & {
      statusCode: number;
    },
  ];
  const chunks: Buffer[] = [];
  for await (const chunk of response) chunks.push(chunk);
  return { status: response.statusCode, text: Buffer.concat(chunks).toString() };
}

test('a page of another site cannot read the server under a name of its own', async (t) => {
  const url = await serve(t, async () => echo, 'ada');
  const { port } = new URL(url);
  for (const host of [
    `evil.example:${port}`,
    'evil.example',
    'localhost.evil.example',
    '127.0.0.10',
  ])
    for (const path of ['/', '/api/restricted-check', '/__qa/mobile']) {
      const { status, text } = await send(url + path, 'GET', { host });
      assert.equal(status, 403, host);
      assert.doesNotMatch(text, /ada/);
    }
  for (const host of [`localhost:${port}`, `LOCALHOST:${port}`, `127.0.0.1:${port}`, 'localhost'])
    assert.equal((await send(url, 'GET', { host })).status, 200, host);
});

test('the worker sees the address that the browser opened', async (t) => {
  const url = await serve(t, async () => echo);
  const { address } = (await (await fetch(`${url}/address?a=1`)).json()) as { address: string };
  assert.equal(address, `${url}/address?a=1`);
});

test('the browser tests can ask for the list of pages', async (t) => {
  const pages = async () => [{ id: 'about' }];
  const server = await startDevServer({ worker: async () => echo, mapsDir: '/none', pages }, 0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${port}/__qa/pages`);
  assert.deepEqual(await response.json(), [{ id: 'about' }]);
});

test('unusual requests get an answer', async (t) => {
  const url = await serve(t, async () => echo);
  const { status, text } = await send(url, 'GET', { 'content-length': '3' }, 'oil');
  assert.equal(status, 200);
  assert.equal((JSON.parse(text) as { body: string }).body, '');
  assert.equal((await send(url, 'TRACE', {})).status, 405);
});
