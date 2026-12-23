import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const origin = 'https://pilot.example';
const get = (path, auth = {}, env = {}) =>
  worker.fetch(new Request(origin + path, { headers: auth }), env);
const ask = async (question, auth = {}, env = {}) => {
  const result = await worker.fetch(
    new Request(origin + '/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...auth },
      body: JSON.stringify({ question }),
    }),
    env,
  );
  assert.equal(result.status, 200);
  return result.json();
};

test('compiled snapshot contains the national observations and explicit missing period', async () => {
  const data = await (await get('/data/public.json')).json();
  assert.deepEqual(data.metrics.combined.rows.at(-2), {
    period: '2026-11',
    value: 1716.74,
    status: 'provisional',
  });
  assert.deepEqual(data.metrics.combined.rows.at(-1), {
    period: '2026-12',
    value: null,
    status: 'missing',
  });
  assert.equal(data.metrics.domestic.rows[7].value, 66195);
  assert.equal(data.metrics.domestic.rows[8].value, null);
  assert.equal(data.gis.assets.length, 8);
  assert.equal(data.gis.layers.length, 5);
  assert.equal(data.founders.routes.length, 3);
  assert.equal(JSON.stringify(data).includes('QA-FIXTURE-047'), false);
  const boundaries = await (await get('/data/nigeria-adm1.geojson')).json();
  assert.equal(new Set(boundaries.features.map((row) => row.properties.name)).size, 37);
});
test('assistant cites oil comparison and identifies the prior month for a change question', async () => {
  const explicit = await ask('Compare oil and condensate in October and November 2026');
  const inferred = await ask('How did oil production change in November?');
  assert.deepEqual(explicit.periods, ['2026-10', '2026-11']);
  assert.deepEqual(inferred.periods, explicit.periods);
  assert.match(
    explicit.lines.find((row) => row.type === 'Calculation').text,
    /29\.03 kb\/d \(1\.72%\)/,
  );
  assert.match(explicit.sources[0].url, /nuprc\.gov\.ng/);
});
test('assistant produces chart parameters, a briefing, a definition and asset evidence', async () => {
  assert.equal((await ask('Chart domestic gas sales in July and August 2026')).chart, true);
  assert.match((await ask('Draft a briefing on crude oil in November 2026')).title, /Briefing/);
  assert.match((await ask('What does MMSCF mean?')).lines[0].text, /million standard cubic feet/);
  const assets = await ask('Where are the gas processing plants?');
  assert.equal(assets.atlas, 'processing');
  assert.equal(assets.sources.length, 2);
});
test('assistant handles ambiguous, conflicting, missing and state-level queries', async () => {
  assert.match((await ask('What changed?')).title, /Which measure/);
  assert.match(
    (await ask('Why are there conflicting figures for October oil?')).lines[0].text,
    /1,687.71/,
  );
  assert.match((await ask('What were domestic gas sales in November 2026?')).title, /unavailable/);
  assert.match((await ask('How much oil did each state produce?')).title, /State-level/);
  assert.match((await ask('Annual gas production in 2026')).title, /Annual aggregate unavailable/);
});
test('server role gate denies the public role on direct and assistant routes', async () => {
  const env = { REVIEWER_USER_IDS: 'qa-reviewer' };
  const publicIdentity = { 'oai-authenticated-user-id': 'qa-public' };
  const reviewerIdentity = { 'oai-authenticated-user-id': 'qa-reviewer' };
  const fakeRole = { ...publicIdentity, 'x-role': 'reviewer' };
  assert.equal((await get('/api/restricted-check', fakeRole, env)).status, 403);
  assert.equal((await get('/api/restricted-check', reviewerIdentity)).status, 403);
  assert.equal((await get('/api/restricted-check', reviewerIdentity, env)).status, 200);
  assert.match(
    (await ask('Can you export the restricted test fixture?', publicIdentity, env)).title,
    /permission required/,
  );
  assert.equal(
    (await ask('Can you export the restricted test fixture?', reviewerIdentity, env)).lines[0].text,
    'QA-FIXTURE-047',
  );
  assert.equal(
    (await get('/api/restricted-check', reviewerIdentity, env)).headers.get('Cache-Control'),
    'no-store',
  );
});
