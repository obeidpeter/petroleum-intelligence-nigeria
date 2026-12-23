// Asks an assistant every question in the case files and prints how many answers are correct.
//
//   GOLDEN_ASSISTANT=new         asks the new assistant instead of the first one
//   GOLDEN_ONLY=points,derived   asks only the questions in these files
//   GOLDEN_SHOW=all or points    also lists each wrong answer, or those of one file
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadCases } from './lib/cases.ts';
import { readFacts } from './lib/facts.ts';
import {
  describeReport,
  missedThresholds,
  onlyCategories,
  runCases,
  type Thresholds,
} from './lib/report.ts';
import { assistants, loadAssistant } from './subject.ts';

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const env = (name: string) => process.env[name] || undefined;

const name = assistants.find((item) => item === (env('GOLDEN_ASSISTANT') ?? 'legacy'));
if (!name) throw new Error(`GOLDEN_ASSISTANT is one of: ${assistants.join(', ')}`);
const only = env('GOLDEN_ONLY');

test(`the ${name} assistant meets the golden thresholds`, async () => {
  const all = JSON.parse(readFileSync(path('thresholds.json'), 'utf8')) as Record<
    typeof name | 'one-file',
    Thresholds
  >;
  const categories = onlyCategories(loadCases(path('.')), only);
  const { ask, isAsked } = await loadAssistant(name);
  const report = runCases(categories, ask, readFacts(path('../../data'), isAsked));
  console.log(describeReport(report, env('GOLDEN_SHOW')));
  assert.deepEqual(report.broken, [], 'cases that cannot be worked out from data/');
  // The first assistant has no goal for a single file.
  if (only && name === 'legacy') return;
  assert.deepEqual(missedThresholds(report, all[only ? 'one-file' : name]), []);
});
