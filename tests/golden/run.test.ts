// Asks the assistant every question in the case files and prints how many answers are correct.
// GOLDEN_SHOW=all, or GOLDEN_SHOW=<category>, also lists each wrong answer with its problems.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadCases } from './lib/cases.ts';
import { readFacts } from './lib/facts.ts';
import { describeReport, missedThresholds, runCases, type Thresholds } from './lib/report.ts';
import { ask, isAsked } from './subject.ts';

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

test('the assistant meets the golden thresholds', () => {
  const thresholds = JSON.parse(readFileSync(path('thresholds.json'), 'utf8')) as Thresholds;
  const report = runCases(loadCases(path('.')), ask, readFacts(path('../../data'), isAsked));
  console.log(describeReport(report, process.env['GOLDEN_SHOW']));
  assert.deepEqual(report.broken, [], 'cases that cannot be worked out from data/');
  assert.deepEqual(missedThresholds(report, thresholds), []);
});
