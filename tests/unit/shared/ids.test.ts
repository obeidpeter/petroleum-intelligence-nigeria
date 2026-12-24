import assert from 'node:assert/strict';
import test from 'node:test';
import { isId, toId } from '../../../src/shared/ids.ts';

test('an id is lower-case words joined by single hyphens', () => {
  for (const id of ['ob3', 'port-harcourt', '2026-round']) assert.equal(isId(id), true, id);
  for (const text of ['', 'Rivers', 'oilOctober', 'a--b', '-a', 'a-', 'a b', 'a/b', '../a', 'a\n'])
    assert.equal(isId(text), false, JSON.stringify(text));
});

test('a name becomes an id', () => {
  assert.equal(toId('Akwa Ibom'), 'akwa-ibom');
  assert.equal(toId('FCT'), 'fct');
  assert.equal(toId(' Oil & gas (2026) '), 'oil-gas-2026');
  assert.equal(toId('Ọ̀ṣun'), 'osun');
  for (const name of ['Rivers', 'Oil & gas fields', 'Ọ̀ṣun']) assert.equal(isId(toId(name)), true);
  assert.throws(() => toId(' – '), RangeError);
});
