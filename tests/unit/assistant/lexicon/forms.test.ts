import assert from 'node:assert/strict';
import test from 'node:test';
import { asDigit, blockForms, bodyForms } from '../../../../src/assistant/lexicon/forms.ts';

test('a block is known by its number, and without what follows the hyphen', () => {
  assert.deepEqual(blockForms('PPL 2A139'), ['PPL2A139', 'block 2A139', '2A139']);
  assert.deepEqual(blockForms('PPL 303-DO'), [
    'PPL303-DO',
    'block 303-DO',
    'PPL 303',
    'PPL303',
    'block 303',
    '303-DO',
  ]);
  assert.deepEqual(blockForms('Block A'), []);
});

test('a body is known without its legal form and its country', () => {
  const cases: [id: string, name: string, forms: string[]][] = [
    ['aba-power', 'Aba Power Limited', ['Aba Power', 'aba-power']],
    ['cac', 'Corporate Affairs Commission', ['cac']],
    ['son', 'Standards Organisation of Nigeria', ['Standards Organisation', 'son']],
    [
      'nmdpra',
      'Nigerian Midstream and Downstream Petroleum Regulatory Authority',
      ['Midstream and Downstream Petroleum Regulatory Authority', 'nmdpra'],
    ],
    // An id with other letters than the name is no name.
    ['mpr', 'Federal Ministry of Oil', ['Ministry of Oil']],
    // One word is too short to be told from others.
    ['oil-company', 'Oil Company', ['oil-company']],
  ];
  for (const [id, name, forms] of cases) assert.deepEqual(bodyForms(id, name), forms, name);
});

test('numerals and number words are one number', () => {
  assert.deepEqual(['ii', 'two', '2', 'vii', 'x', 'field'].map(asDigit), [
    '2',
    '2',
    '2',
    '7',
    'x',
    'field',
  ]);
});
