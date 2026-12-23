import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorker, type Env } from '../../../src/worker/router.ts';
import { makeData } from '../../fixtures/dataset.ts';

const image = new Uint8Array([0, 255, 128]);
const worker = createWorker({
  dataset: makeData().dataset,
  files: {
    '/': { type: 'text/html; charset=UTF-8', hash: 'a', body: '<p>₦</p>' },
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
    assert.match(page.headers.get('content-security-policy') ?? '', /default-src 'self'/);
    assert.equal(await page.text(), '<p>₦</p>');
  }
  // Twice, because the bytes are decoded once and shared by every response.
  for (let time = 0; time < 2; time++)
    assert.deepEqual(new Uint8Array(await (await send('/image.png')).arrayBuffer()), image);
});

test('HEAD answers like GET without the content', async () => {
  const response = await send('/image.png', { method: 'HEAD' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(await response.text(), '');
});

test('unknown addresses and names from the object prototype are not found', async () => {
  for (const path of ['/nope', '/api/nope', '/constructor', '/__proto__'])
    assert.equal((await send(path)).status, 404, path);
});

test('each route answers its own method only, and GET routes answer HEAD', async () => {
  for (const path of ['/data/public.json', '/api/permissions']) {
    assert.equal((await send(path)).status, 200, path);
    assert.equal((await send(path, { method: 'HEAD' })).status, 200, path);
    assert.equal((await send(path, { method: 'POST' })).status, 404, path);
  }
  assert.equal((await send('/api/ask')).status, 404);
  assert.equal((await send('/', { method: 'POST' })).status, 404);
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
