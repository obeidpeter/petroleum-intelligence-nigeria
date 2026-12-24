// The questions of tests/fixtures/new-measures.ts, graded like the golden set.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { answer } from '../../../src/assistant/index.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { newMeasures } from '../../fixtures/new-measures.ts';
import { readFacts } from '../../golden/lib/facts.ts';
import { grade } from '../../golden/lib/grade.ts';

const facts = readFacts(fileURLToPath(new URL('../../../data', import.meta.url)));
const { data, now } = realContext;

for (const item of newMeasures(facts))
  test(item.question, () => {
    const response = answer(data, item.question, { now });
    assert.deepEqual(grade(item, response, facts), { problems: [], silentWrong: false });
  });
