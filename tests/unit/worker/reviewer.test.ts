import assert from 'node:assert/strict';
import test from 'node:test';
import { isReviewer } from '../../../src/worker/reviewer.ts';
import { createWorker, type Env } from '../../../src/worker/router.ts';
import { makeSiteData } from '../../fixtures/data.ts';

const request = (identity?: string) =>
  new Request('https://site.example/api/restricted-check', {
    headers: identity === undefined ? {} : { 'oai-authenticated-user-id': identity },
  });

test('nobody is a reviewer when the setting is unset, empty or not a string', () => {
  for (const env of [undefined, null, {}]) assert.equal(isReviewer(request('ada'), env), false);
  for (const setting of [undefined, null, '', ' ', ',', 7, true, {}, ['ada'], { ada: true }])
    for (const identity of ['ada', '', 'undefined', 'null', '7', 'true', '[object Object]'])
      assert.equal(
        isReviewer(request(identity), { REVIEWER_USER_IDS: setting }),
        false,
        `${JSON.stringify(setting)} and "${identity}"`,
      );
});

test('a setting with a mistake in it makes nobody a reviewer', () => {
  for (const setting of ['["ada"]', '"ada"', 'ada;grace', 'ada grace', 'ada,,grace', 'ada,', '*'])
    for (const identity of ['ada', 'grace', setting, '*'])
      assert.equal(
        isReviewer(request(identity), { REVIEWER_USER_IDS: setting }),
        false,
        `${setting} and ${identity}`,
      );
});

test('a listed id is a reviewer, with or without spaces around it in the setting', () => {
  for (const setting of ['ada', ' ada ', 'grace, ada', 'grace,\n ada\t'])
    assert.equal(isReviewer(request('ada'), { REVIEWER_USER_IDS: setting }), true, setting);
  assert.equal(isReviewer(request('user|a.d@x-1'), { REVIEWER_USER_IDS: 'user|a.d@x-1' }), true);
});

test('the id must match exactly', () => {
  const env = { REVIEWER_USER_IDS: 'ada, grace' };
  // A repeated header arrives as one value with a comma in it.
  for (const identity of [
    undefined,
    '',
    'Ada',
    'ad',
    'adaa',
    'ada, grace',
    'ada,grace',
    'eve, ada',
  ])
    assert.equal(isReviewer(request(identity), env), false, identity);
});

const worker = createWorker({ dataset: makeSiteData(), files: {}, version: 'test' });

test('the reviewer record and role are for a reviewer only', async () => {
  const env: Env = { REVIEWER_USER_IDS: 'ada' };
  const get = async (path: string, identity: string, current?: Env | null) => {
    const headers = { 'oai-authenticated-user-id': identity, 'x-role': 'reviewer' };
    const response = await worker.fetch(
      new Request('https://site.example' + path, { headers }),
      current,
    );
    return `${response.status} ${await response.text()}`;
  };
  assert.match(await get('/api/restricted-check', 'ada', env), /^200 .*QA-FIXTURE-047/);
  assert.match(await get('/api/restricted-check', 'grace', env), /^403 /);
  for (const none of [undefined, null])
    assert.match(await get('/api/restricted-check', 'ada', none), /^403 /);
  assert.equal(await get('/api/permissions', 'ada', env), '200 {"role":"reviewer"}');
  for (const [identity, current] of [
    ['grace', env],
    ['ada', undefined],
    ['ada', null],
  ] as const)
    assert.equal(
      await get('/api/permissions', identity, current),
      '200 {"role":"public-data viewer"}',
    );
});

test('the assistant shows the reviewer record to a reviewer only', async () => {
  const answer = async (id: string) => {
    const response = await worker.fetch(
      new Request('https://site.example/api/ask', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'oai-authenticated-user-id': id },
        body: '{"question":"Show the restricted fixture"}',
      }),
      { REVIEWER_USER_IDS: 'ada' },
    );
    return response.text();
  };
  assert.match(await answer('ada'), /QA-FIXTURE-047/);
  assert.match(await answer('grace'), /Reviewer permission required/);
  assert.doesNotMatch(await answer('grace'), /QA-FIXTURE-047/);
});
