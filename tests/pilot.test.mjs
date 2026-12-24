// Builds the worker and tests it. Expected values come from the files in data/.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from '../scripts/lib/bundle.ts';
import { publicScope } from './fixtures/public-scope.ts';
import { loadCases } from './golden/lib/cases.ts';
import { loadAssistant } from './golden/subject.ts';

// A build of its own, because dist/ may be absent or older than the code.
const output = mkdtempSync(join(tmpdir(), 'pilot-'));
after(() => rmSync(output, { recursive: true }));
await build({ outDir: output, mapsDir: join(output, 'maps') });
const { default: worker } = await import(pathToFileURL(join(output, 'server/index.js')).href);

const read = (path) =>
  JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));
const readAll = (folder) =>
  readdirSync(new URL(`../data/${folder}`, import.meta.url)).map((file) =>
    read(`${folder}/${file}`),
  );
/** The records that the public dataset holds. */
const readPublic = (folder) => readAll(folder).filter(({ id }) => publicScope[folder].includes(id));
const series = Object.fromEntries(readAll('series').map((item) => [item.id, item]));
const published = (id) => series[id].observations.filter((row) => row.value !== null);
const monthName = (period) =>
  new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${period}-01T00:00:00Z`),
  );
const twoDecimals = (value) =>
  value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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

test('the public dataset holds the first records and the months without a figure', async () => {
  const data = await (await get('/data/public.json')).json();
  assert.deepEqual(Object.keys(data.metrics).sort(), publicScope.series);
  for (const [id, { rows }] of Object.entries(data.metrics))
    assert.deepEqual(
      rows.map((row) => [row.period, row.value]),
      series[id].observations
        .filter((row) => row.period >= publicScope.month)
        .map((row) => [row.period, row.value]),
    );
  const sameIds = (records, expected) =>
    assert.deepEqual(records.map((item) => item.id).sort(), expected.map((item) => item.id).sort());
  const assets = readPublic('assets');
  sameIds(data.gis.assets, assets);
  sameIds(
    data.gis.layers,
    read('layers.json').filter((layer) => assets.some((asset) => asset.layer === layer.id)),
  );
  sameIds(data.founders.routes, readPublic('routes'));
  assert.equal(JSON.stringify(data).includes('QA-FIXTURE-047'), false);
  const boundaries = await (await get('/data/nigeria-adm1.geojson')).json();
  assert.deepEqual(
    boundaries.features.map((row) => row.properties.name).sort(),
    read('states.json')
      .map((state) => state.boundaryName)
      .sort(),
  );
});
test('the assistant compares two months and finds the month before by itself', async () => {
  // The question about one month compares it with the month before, which may have no figure.
  const rows = series.combined.observations;
  const at = rows.findLastIndex(
    (row, index) => row.value !== null && rows[index - 1]?.value != null,
  );
  assert.ok(at > 0, 'no two months in a row have a figure');
  const [before, last] = [rows[at - 1], rows[at]];
  const explicit = await ask(
    `Compare oil and condensate in ${monthName(before.period)} and ${monthName(last.period)}`,
  );
  const inferred = await ask(`How did oil production change in ${monthName(last.period)}?`);
  const change = Math.abs(last.value - before.value);
  const percent = twoDecimals((change / before.value) * 100);
  for (const { kind, query, blocks, citations } of [explicit, inferred]) {
    assert.equal(kind, 'answer');
    assert.deepEqual(query.measures, ['combined']);
    assert.deepEqual(query.periods, [before.period, last.period]);
    const calculation = blocks.find((block) => block.type === 'calc').text;
    assert.ok(calculation.includes(`${twoDecimals(change)} kb/d (${percent}%)`), calculation);
    assert.deepEqual(
      blocks.filter((block) => block.type === 'stat').map((stat) => [stat.period, stat.value]),
      [before, last].map((row) => [row.period, row.value]),
    );
    assert.equal(citations[0].url, read(`sources/${series.combined.source}.json`).url);
  }
});
test('the assistant links to a chart, quotes a definition and lists the plants', async () => {
  const chart = await ask(
    `Chart domestic gas sales in ${monthName(published('domestic').at(-1).period)}`,
  );
  assert.ok(chart.links.some(({ href }) => /^\/explore\?.*domestic/.test(href)));
  assert.equal(
    (await ask('What does MMSCF mean?')).blocks[0].text,
    read('glossary/mmscf.json').definition,
  );
  const plants = readAll('assets').filter((asset) => asset.layer === 'processing');
  assert.deepEqual(
    (await ask('Where are the gas processing plants?')).query.entities.toSorted(),
    plants.map(({ id }) => `asset/${id}`).sort(),
  );
});
test('the assistant says what it needs to know and what the site does not have', async () => {
  const vague = await ask('What changed?');
  assert.equal(vague.kind, 'clarify');
  assert.ok(vague.options.length > 1);
  const [year, month] = published('domestic').at(-1).period.split('-').map(Number);
  const next = new Date(Date.UTC(year, month)).toISOString().slice(0, 7);
  const missing = await ask(`What were domestic gas sales in ${monthName(next)}?`);
  assert.equal(missing.kind, 'not_covered');
  assert.deepEqual(missing.query.measures, ['domestic']);
  assert.deepEqual(missing.coverage.missing, [next]);
  assert.equal((await ask('How much oil did each state produce?')).kind, 'not_covered');
});
test('server role gate denies the public role on direct and assistant routes', async () => {
  const env = { REVIEWER_USER_IDS: 'qa-reviewer' };
  const publicIdentity = { 'oai-authenticated-user-id': 'qa-public' };
  const reviewerIdentity = { 'oai-authenticated-user-id': 'qa-reviewer' };
  const fakeRole = { ...publicIdentity, 'x-role': 'reviewer' };
  assert.equal((await get('/api/restricted-check', fakeRole, env)).status, 403);
  assert.equal((await get('/api/restricted-check', reviewerIdentity)).status, 403);
  assert.equal((await get('/api/restricted-check', reviewerIdentity, env)).status, 200);
  for (const [identity, kind] of [
    [publicIdentity, 'denied'],
    [reviewerIdentity, 'not_covered'],
  ]) {
    const answer = await ask('Can you export the restricted test fixture?', identity, env);
    assert.equal(answer.kind, kind);
    assert.equal(JSON.stringify(answer).includes('QA-FIXTURE-047'), false);
  }
  assert.equal(
    (await get('/api/restricted-check', reviewerIdentity, env)).headers.get('Cache-Control'),
    'no-store',
  );
});

// Nothing gets lost when the code is made smaller, and nothing when an answer is sent as text.
test('the built worker gives the same answers as the source', async (t) => {
  const answer = await loadAssistant();
  t.mock.timers.enable({ apis: ['Date'] });
  const different = [];
  for (const { cases } of loadCases('tests/golden'))
    for (const { id, question, now: day = '2026-12-23' } of cases) {
      t.mock.timers.setTime(Date.parse(`${day}T12:00:00Z`));
      const expected = JSON.parse(JSON.stringify(answer(question, day)));
      if (JSON.stringify(await ask(question)) !== JSON.stringify(expected)) different.push(id);
    }
  assert.deepEqual(different, []);
});
