import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { loadCases } from './cases.ts';
import { makeCase, makeFacts, makeResponse } from './made-up.ts';
import { describeReport, missedThresholds, onlyCategories, runCases } from './report.ts';
import type { Expectation } from './types.ts';

async function folderWith(t: TestContext, files: Record<string, unknown>) {
  const folder = await mkdtemp(join(tmpdir(), 'golden-'));
  t.after(() => rm(folder, { recursive: true }));
  for (const [name, content] of Object.entries(files))
    await writeFile(join(folder, name), JSON.stringify(content));
  return folder;
}
const oil: Expectation = { kind: 'answer', measures: ['oil'] };
const gas: Expectation = { kind: 'answer', measures: ['gas'] };

test('case files are read by category, without private files and thresholds', async (t) => {
  const folder = await folderWith(t, {
    'points.json': [makeCase(oil)],
    'compare.json': [],
    '_notes.json': { anything: true },
    'thresholds.json': {},
  });
  assert.deepEqual(
    loadCases(folder).map(({ name, cases }) => [name, cases.length]),
    [
      ['compare', 0],
      ['points', 1],
    ],
  );
  assert.deepEqual(loadCases(await folderWith(t, {})), []);
});

test('the suite can be limited to some files', () => {
  const all = ['compare', 'derived', 'points'].map((name) => ({ name, cases: [] }));
  const names = (files?: string) => onlyCategories(all, { files }).map(({ name }) => name);
  assert.deepEqual(names(), ['compare', 'derived', 'points']);
  assert.deepEqual(names('points, compare'), ['points', 'compare']);
  assert.throws(() => names('point'), /no file point\.json/);
});

test('the suite can be limited to the questions that belong to an intent', () => {
  const about = (id: string, intent?: string | string[]) =>
    makeCase({ kind: 'answer', ...(intent ? { intent } : {}) }, id);
  const all = [
    {
      name: 'glossary',
      cases: [about('glossary-001', 'glossary'), about('glossary-002', 'series')],
    },
    { name: 'regulators', cases: [about('regulators-001', ['regulator', 'glossary'])] },
    { name: 'topics', cases: [about('topics-001')] },
  ];
  const ids = (intents: string, files?: string) =>
    onlyCategories(all, { intents, files }).flatMap(({ cases }) => cases.map(({ id }) => id));
  assert.deepEqual(ids('glossary'), ['glossary-001']);
  assert.deepEqual(ids('regulator, series'), ['glossary-002', 'regulators-001']);
  assert.deepEqual(ids('none'), ['topics-001']);
  assert.deepEqual(ids('series', 'regulators'), []);
  assert.throws(() => ids('glosary'), /belongs to the intent "glosary"/);
});

test('a broken case file is refused', async (t) => {
  const item = makeCase(oil);
  const faults: [unknown, RegExp][] = [
    [{ cases: [] }, /points\.json is not a list/],
    [[item, item], /the id appears twice/],
    [[makeCase(oil, 'compare-001')], /the id must be "points-"/],
    [[{ ...item, question: ' ' }], /1 to 420 characters/],
    [[{ ...item, status: 'done' }], /status "done"/],
    [[{ ...item, status: 'pending' }], /pending needs pendingOn/],
    [[{ ...item, now: 'today' }], /now "today"/],
    [[{ ...item, pending: 'rigs' }], /unknown key "pending"/],
    [[{ ...item, expect: { ...oil, mention: ['x'] } }], /unknown key "expect\.mention"/],
    [[{ ...item, expect: { kind: 'anwser' } }], /unknown kind "anwser"/],
    [[{ ...item, expect: undefined }], /no expected kind/],
  ];
  for (const [content, message] of faults) {
    const folder = await folderWith(t, { 'points.json': content });
    assert.throws(() => loadCases(folder), message);
  }
});

const report = () =>
  runCases(
    [
      {
        name: 'points',
        cases: [
          makeCase(oil, 'points-001'),
          makeCase(gas, 'points-002'),
          { ...makeCase(oil, 'points-003'), question: 'Crash' },
          { ...makeCase(oil, 'points-004'), status: 'pending', pendingOn: 'rigs' },
          makeCase({ kind: 'answer', periods: 'latest' }, 'points-005'),
        ],
      },
    ],
    (question) => {
      if (question === 'Crash') throw new Error('Out of order');
      return makeResponse();
    },
    makeFacts(),
  );

test('the report counts right, wrong, silent, pending and broken cases', () => {
  const { results, pending, broken } = report();
  assert.deepEqual(
    results.map(({ item, problems, silentWrong }) => [item.id, problems.length, silentWrong]),
    [
      ['points-001', 0, false],
      ['points-002', 1, true],
      ['points-003', 1, false],
    ],
  );
  assert.equal(pending.get('points'), 1);
  assert.equal(broken.length, 1);
  assert.match(broken[0] ?? '', /^points-005: /);

  const text = describeReport(report());
  assert.match(text, /points +1\/3 +33\.3% +1 +1\n/);
  assert.match(text, /Silent wrong answers: 1\n +points-002 .*\n +measures oil, expected gas/);
  assert.doesNotMatch(text, /points-003/);
  assert.match(describeReport(report(), 'points'), /points-003[^]*the assistant threw: Out of/);
  assert.match(describeReport(report(), 'compare'), /Wrong answers \(compare\): 0/);
});

test('a case about figures that the assistant is not asked about is left out', () => {
  const june = (id: string) =>
    makeCase({ kind: 'answer', measures: ['oil'], periods: 'latest' }, id);
  const facts = makeFacts();
  const none = { ...facts, measures: {} };
  const run = (own: typeof facts, everything?: typeof facts) =>
    runCases(
      [{ name: 'points', cases: [june('points-001')] }],
      () => makeResponse(),
      own,
      everything,
    );
  assert.deepEqual(run(none, facts).leftOut, ['points-001']);
  assert.deepEqual(run(none, facts).broken, []);
  assert.match(describeReport(run(none, facts)), /No active golden cases/);
  // Without other figures to look at, it is a mistake in the case.
  assert.equal(run(none).broken.length, 1);
  assert.deepEqual(run(facts).leftOut, []);
});

test('the date in a case is passed on, and otherwise a fixed one', () => {
  const dates: string[] = [];
  const cases = [makeCase(oil), { ...makeCase(oil), now: '2027-01-05' }];
  const ask = (_: string, now: string) => {
    dates.push(now);
    return makeResponse();
  };
  runCases([{ name: 'points', cases }], ask, makeFacts());
  assert.deepEqual(dates, ['2026-12-23', '2027-01-05']);
});

test('each threshold can be missed', () => {
  const missed = (
    minimumCases: number,
    minimumAccuracy: number,
    maximumSilentWrong: number | null,
  ) => missedThresholds(report(), { minimumCases, minimumAccuracy, maximumSilentWrong }).join('; ');
  assert.equal(missed(3, 0.33, 1), '');
  assert.equal(missed(0, 0, null), '');
  assert.match(missed(4, 0, null), /^3 active cases, and at least 4/);
  assert.match(missed(0, 0.95, null), /^accuracy 33\.3%, and at least 95\.0%/);
  assert.match(missed(0, 0, 0), /^1 silent wrong answers, and at most 0/);
  const incomplete = { minimumCases: 0, minimumAccuracy: 0 };
  assert.throws(() => missedThresholds(report(), incomplete as never), /thresholds\.json needs/);
});

test('without cases the report is empty and only minimumCases can be missed', () => {
  const empty = runCases([], () => makeResponse(), makeFacts());
  assert.equal(describeReport(empty), 'No active golden cases.');
  const limits = { minimumCases: 0, minimumAccuracy: 0.95, maximumSilentWrong: 0 };
  assert.deepEqual(missedThresholds(empty, limits), []);
  assert.equal(missedThresholds(empty, { ...limits, minimumCases: 1 }).length, 1);
});
