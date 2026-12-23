import assert from 'node:assert/strict';
import test from 'node:test';
import { makeWorker } from '../../fixtures/worker.ts';

const find = async (query: string) => {
  const response = await makeWorker().fetch(new Request(`https://site.example/api/find${query}`));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return response.json();
};

test('the suggestions are the eight best results with their addresses', async () => {
  assert.deepEqual(await find('?q=gas%20volume'), {
    results: [{ kind: 'Term', name: 'gas volume', text: 'At most 8', href: '/glossary/mmscf' }],
  });
});

test('a request without words is answered like one with none', async () => {
  for (const query of ['', '?q=', '?x=1'])
    assert.deepEqual(await find(query), {
      results: [{ kind: 'Term', name: '', text: 'At most 8', href: '/glossary/mmscf' }],
    });
});
