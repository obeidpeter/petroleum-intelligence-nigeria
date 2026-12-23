import assert from 'node:assert/strict';
import test from 'node:test';
import { tagged } from '../../../fixtures/assistant.ts';

test('words for calculations are marked, known or not', () => {
  const names = (text: string) => tagged(text, 'operation').map((span) => span.value.name);
  assert.deepEqual(names('average oil'), ['mean']);
  assert.deepEqual(names('highest and lowest oil'), ['max', 'min']);
  assert.deepEqual(names('median oil'), ['unsupported']);
  assert.deepEqual(names('oil in June'), []);
});

test('a word with another sense is no calculation', () => {
  const names = (text: string) => tagged(text, 'operation').map((span) => span.value.name);
  // The record is the highest figure, unless somebody records it or it is "on record".
  assert.deepEqual(names('What is the record oil production?'), ['max']);
  assert.deepEqual(names('record gas production'), ['max']);
  assert.deepEqual(names('how much oil did Nigeria record in June'), []);
  assert.deepEqual(names('oil production records'), []);
  assert.deepEqual(names('lowest oil on record'), ['min']);
  // Total is a company here.
  assert.deepEqual(names("Total's oil production"), []);
  assert.deepEqual(names('total oil production'), ['sum']);
  assert.deepEqual(names('please share the oil production'), []);
  assert.deepEqual(names('share of oil'), ['share']);
});
