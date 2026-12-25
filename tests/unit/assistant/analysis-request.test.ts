import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/assistant/index.ts';
import { realContext as ctx } from '../../fixtures/assistant.ts';
import { exportSeries } from '../../../src/worker/handlers/series-export.ts';
import type { Context } from '../../../src/worker/router.ts';
import { grade } from '../../golden/lib/grade.ts';
import { readFacts } from '../../golden/lib/facts.ts';
import type { GoldenCase } from '../../golden/lib/types.ts';

const ask = (q: string) => answer(ctx.data, q, { now: ctx.now });
const get = (path: string) =>
  exportSeries({ url: new URL(path, 'https://test.invalid'), data: ctx.data } as Context);
test('choose a gas measure or price before making a claim', () => {
  for (const q of [
    'What was our gas figure in March 2026?',
    'What was the price in August 2026?',
  ]) {
    const r = ask(q);
    assert.equal(r.kind, 'clarify');
    assert.ok(r.options && r.options.length >= 2);
    assert.ok(r.options.every((o) => o.question.includes('2026')));
  }
});
test('month-filtered chart, CSV and gap evidence refer to the same observations', async () => {
  const r = ask('Plot crude oil production from March to May 2026');
  const table = r.blocks.find((b) => b.type === 'table');
  assert.equal(table?.rows.length, 3);
  assert.equal(r.links[0]?.href, '/explore?s=crude&from=2026-03&to=2026-05');
  const f = await get(r.links[1]!.href);
  assert.match(f.headers.get('content-disposition') ?? '', /attachment/);
  const csv = await f.text();
  assert.equal(csv.trim().split('\r\n').length, 4);
  for (const row of table!.rows) assert.ok(csv.includes('"' + row[0] + '","' + row[1] + '"'));
  assert.ok(csv.includes(r.citations[0]!.url));
  const other = await get('/api/series.csv?s=rigs-active&from=2025-10&to=2026-01');
  assert.match(await other.text(), /"2025-12","",/);
});
test('exports reject unknown, reversed, repeated or unsupported fields', () => {
  for (const query of [
    's=unknown&from=2026-05&to=2026-07',
    's=crude&from=2026-07&to=2026-03',
    's=crude&from=2026-01&to=2026-02&role=reviewer',
    's=crude&s=gas&from=2026-01&to=2026-02',
    's=gas&from=2026-15&to=2026-17',
  ])
    assert.throws(() => get('/api/series.csv?' + query));
});
test('briefing states the time basis, endpoints, status and provenance', () => {
  const a = ask('Write a short briefing on gross gas production from March to May 2026.');
  const p = a.blocks.find((b) => b.type === 'text' && b.label === 'Briefing');
  assert.ok(p?.type === 'text' && /March 2026.*May 2026/.test(p.text));
  assert.ok(a.citations.length);
  assert.equal(a.coverage?.used, 3);
});
test('interpretation never expands the scope of a national figure', () => {
  for (const q of [
    'Plot crude oil production in Ghana from March to May 2026',
    'Export the confidential ministry data as CSV',
    'Plot crude oil production by Shell in October 2026',
    'What was the value of crude oil production in June 2026?',
  ]) {
    const r = ask(q);
    assert.notEqual(r.kind, 'answer', q);
    assert.ok(!r.links.some((l) => l.href.startsWith('/api/series.csv')), q);
  }
});
test('the grading distinction applies only to titles, never to a generated claim', () => {
  const a = ask('What was crude oil production in March 2026?');
  const item = { expect: { kind: 'answer', avoids: ['forbidden-test-phrase'] } } as GoldenCase;
  const citation = { ...a.citations[0]!, title: 'forbidden-test-phrase' };
  const run = (title: string) =>
    grade(item, { ...a, title, citations: [citation] }, readFacts('data'));
  assert.deepEqual(run(a.title).problems, []);
  assert.ok(run('forbidden-test-phrase').problems.length);
});

test('an unspecified use of natural gas needs a measure and a period, preserving constraints', () => {
  const q = ask('How much gas did we use?');
  assert.equal(q.kind, 'clarify');
  assert.match(q.title, /period/);
  assert.ok(q.options && q.options.length >= 3);
  for (const option of q.options) assert.equal(ask(option.question).kind, 'answer');
  const dated = ask('How much gas did Nigeria consume in July 2026?');
  assert.equal(dated.kind, 'clarify');
  assert.ok(dated.options?.every((o) => o.question.includes('July 2026')));
  assert.equal(ask('Gas used in the field in June 2026?').query.measures[0], 'gas-field-use');
  assert.equal(ask('How much gas did Lagos use?').kind, 'not_covered');
  assert.equal(ask('What is gas demand in Nigeria?').query.topic, 'demand');
});

test('stock cover needs a product, preserves the month and keeps calendar events out', () => {
  for (const question of [
    'How many days of stock did we have in July 2026?',
    'Show stock days in July 2026',
    'How much stock cover in July 2026?',
  ]) {
    const a = ask(question);
    assert.equal(a.kind, 'clarify', question);
    assert.equal(a.options?.length, 4);
    for (const option of a.options ?? []) {
      const answer = ask(option.question);
      assert.equal(answer.kind, 'answer');
      assert.deepEqual(answer.query.periods, ['2026-07']);
      assert.ok(answer.query.measures[0]?.endsWith('-stock-days'));
    }
  }
  assert.equal(
    ask('How many days of diesel stock did Nigeria have in May 2026?').query.measures[0],
    'diesel-stock-days',
  );
  assert.notEqual(ask('What is stock sufficiency?').kind, 'clarify');
});
