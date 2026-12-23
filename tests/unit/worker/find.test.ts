import assert from 'node:assert/strict';
import test from 'node:test';
import { makeWorker } from '../../fixtures/worker.ts';

const find = async (query: string) => {
  const response = await makeWorker().fetch(new Request(`https://site.example/api/find${query}`));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return (await response.json()) as { results: unknown[]; readAs?: string };
};

const result = (name: string) => ({
  kind: 'Term',
  name,
  text: `About ${name}`,
  href: `/glossary?q=${name.toLowerCase()}#terms`,
});

test('the suggestions are the best results with their whole addresses', async () => {
  assert.deepEqual(await find('?q=Gas%20volume'), {
    results: [result('Gas'), result('volume')],
    readAs: 'gas volume',
  });
});

test('there are eight suggestions at most, and none is there twice', async () => {
  const words = [...'aabcdefghijk'];
  assert.deepEqual((await find(`?q=${words.join('+')}`)).results, [...'abcdefgh'].map(result));
});

test('a request without words finds nothing', async () => {
  for (const query of ['', '?q=', '?x=1']) assert.deepEqual(await find(query), { results: [] });
});
