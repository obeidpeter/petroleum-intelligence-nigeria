// Asks the new assistant every golden question and then everything it offers to ask instead.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { contextFor, trace } from '../../src/assistant/pipeline.ts';
import { siteData } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';
import { loadCases } from './lib/cases.ts';
import { defaultNow } from './lib/report.ts';

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

test('every question that a reply offers leads somewhere', async () => {
  const data = siteData(await loadData(path('../../data')));
  const cases = loadCases(path('.')).flatMap((category) => category.cases);
  let count = 0;
  const useless: string[] = [];
  for (const { id, question, now = defaultNow } of cases) {
    const context = contextFor(data, now);
    const { response, dropped } = trace(question, context);
    // The visitor does not see these, but the intent that offered them should not have.
    useless.push(...dropped.map((option) => `${id} may not offer "${option.question}"`));
    for (const option of response.options ?? []) {
      count++;
      const { kind } = trace(option.question, context).response;
      if (kind !== 'answer' && kind !== 'not_covered')
        useless.push(`${id}: "${option.question}" gets the reply ${kind}`);
    }
  }
  assert.deepEqual(useless, []);
  assert.ok(count > 0, 'no reply offered anything');
});
