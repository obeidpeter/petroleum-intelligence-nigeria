import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';
import { createDevServer, type WorkerModule } from '../../../scripts/lib/dev-server.ts';

/** Reports what the worker received. */
const echo: WorkerModule = {
  fetch: async (request, env) =>
    Response.json({
      method: request.method,
      identity: request.headers.get('oai-authenticated-user-id'),
      reviewers: env?.REVIEWER_USER_IDS ?? null,
      body: await request.text(),
    }),
};
async function serve(t: TestContext, worker: () => Promise<WorkerModule>, reviewerId?: string) {
  const server = createDevServer({ worker, reviewerId, mapsDir: '/nonexistent' });
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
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
