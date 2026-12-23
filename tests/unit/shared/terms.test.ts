import assert from 'node:assert/strict';
import test from 'node:test';
import { describeTerms } from '../../../src/shared/terms.ts';
import { loadData } from '../../../src/data/load.ts';
import type { Entity } from '../../../src/shared/types.ts';

const terms = (changes: Partial<Entity.Source['terms']>): Entity.Source['terms'] => ({
  policy: 'aggregates',
  status: 'not-found',
  statement: 'No terms found. Pages read: https://publisher.example/',
  attribution: 'Test publisher',
  decidedOn: '2025-04-02',
  ...changes,
});

test('an open licence is named with the credit it asks for', () => {
  assert.equal(
    describeTerms(
      terms({
        policy: 'publish',
        status: 'open-licence',
        licence: 'CC BY 4.0',
        attribution: 'Test publisher, 2025',
      }),
    ),
    'Open licence: CC BY 4.0. Credit: Test publisher, 2025.',
  );
});

test('stated terms are quoted', () => {
  const statement = 'Copying is allowed if the source is named';
  assert.equal(
    describeTerms(terms({ policy: 'publish', status: 'stated', statement })),
    'The publisher states: “Copying is allowed if the source is named.”',
  );
});

test('what the site shows follows from the policy of the source', () => {
  assert.match(describeTerms(terms({})), /^No reuse terms were found.* totals, averages/);
  assert.match(describeTerms(terms({ policy: 'link' })), /^No reuse terms were found.* no figures/);
  assert.match(
    describeTerms(terms({ policy: 'link', status: 'restricted' })),
    /^The publisher restricts reuse/,
  );
});

test('no reader sees the list of pages that were read', async () => {
  const { sources } = await loadData(new URL('../../../data/', import.meta.url).pathname);
  assert.ok(sources.length);
  for (const source of sources)
    assert.doesNotMatch(describeTerms(source.terms), /Pages read|rendered|https?:/, source.id);
});
