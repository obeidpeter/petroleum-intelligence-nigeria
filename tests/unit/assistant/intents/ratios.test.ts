import assert from 'node:assert/strict';
import test from 'node:test';
import { ratioFacts, ratioQuestions } from '../../../fixtures/ratios.ts';
import { commonMonth, publishedMonths, workOut } from '../../../fixtures/worked.ts';

test('there are thirty questions of each kind, and every figure can be worked out', () => {
  const kinds = new Set(ratioQuestions.map(({ about }) => about));
  assert.equal(kinds.size, 6);
  for (const kind of kinds)
    assert.ok(ratioQuestions.filter(({ about }) => about === kind).length >= 30, kind);
  assert.equal(new Set(ratioQuestions.map(({ question }) => question)).size, ratioQuestions.length);
  for (const { question, measures, months, figures } of ratioQuestions) {
    const latest = months === 'common' ? commonMonth(ratioFacts, measures) : 'latest';
    for (const figure of figures)
      assert.ok(Number.isFinite(workOut(figure.replace(/^\*/, ''), ratioFacts, latest)), question);
    for (const id of measures) assert.ok(publishedMonths(ratioFacts, id, '2000..2100').length, id);
  }
});
