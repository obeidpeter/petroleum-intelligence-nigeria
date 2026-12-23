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
