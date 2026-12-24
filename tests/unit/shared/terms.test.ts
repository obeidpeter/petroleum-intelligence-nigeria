import assert from 'node:assert/strict';
import test from 'node:test';
import { describeTerms } from '../../../src/shared/terms.ts';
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

test('a licence that the credit names is not named twice', () => {
  const attribution = 'Test publisher. Licensed CC BY 4.0.';
  assert.equal(
    describeTerms(
      terms({ policy: 'publish', status: 'open-licence', licence: 'CC BY 4.0', attribution }),
    ),
    'Open licence. Credit: Test publisher. Licensed CC BY 4.0.',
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
  // A law is linked and described. What it sets, such as a day or a share, is stated on the pages.
  const law = describeTerms(terms({ policy: 'link', status: 'not-applicable' }));
  assert.match(law, /in its own words/);
  assert.doesNotMatch(law, /no figures/);
});
