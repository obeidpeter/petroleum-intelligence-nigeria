import assert from 'node:assert/strict';
import test from 'node:test';
import { isWithin } from '../../../src/shared/tolerance.ts';

test('the limit itself is allowed, however the decimals come out', () => {
  assert.ok(1.02 - 1.01 > 0.01);
  assert.ok(isWithin(1.02, 1.01, 0.01));
  assert.ok(isWithin(0.1 + 0.2, 0.3, 0));
  assert.ok(isWithin(1_923_262.01, 1_923_262, 0.01));
  assert.ok(!isWithin(1.03, 1.01, 0.01));
  assert.ok(!isWithin(1.0101, 1.01, 0));
});
