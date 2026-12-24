import assert from 'node:assert/strict';
import test from 'node:test';
import { fromRuns, toRuns } from '../../../src/shared/runs.ts';

test('equal values in a row are written once, and the list comes back whole', () => {
  const values = ['a', 'a', 'a', null, 'b', null, null, 'a'];
  const runs = toRuns(values);
  assert.deepEqual(runs, [
    ['a', 3],
    [null, 1],
    ['b', 1],
    [null, 2],
    ['a', 1],
  ]);
  assert.deepEqual(fromRuns(runs), values);
  assert.deepEqual(fromRuns(toRuns([])), []);
});
