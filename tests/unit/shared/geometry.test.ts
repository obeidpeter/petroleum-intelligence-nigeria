import assert from 'node:assert/strict';
import test from 'node:test';
import {
  areaOf,
  boxOf,
  cutRing,
  distanceTo,
  isInside,
  readLine,
  simplify,
  toPath,
  writeLine,
  type Line,
} from '../../../src/shared/geometry.ts';

const square: Line = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];

test('a line keeps every point that lies away from it, and its ends', () => {
  const line: Line = [
    [0, 0],
    [5, 0.1],
    [10, 3],
    [15, 0.1],
    [20, 0],
  ];
  assert.deepEqual(simplify(line, 2), [
    [0, 0],
    [10, 3],
    [20, 0],
  ]);
  assert.deepEqual(simplify(line, 0.01), line);
});

test('the distance is to the nearest place on a line, also beyond its ends', () => {
  assert.equal(distanceTo([5, 3], [0, 0], [10, 0]), 3);
  assert.equal(distanceTo([13, 4], [0, 0], [10, 0]), 5);
  assert.equal(distanceTo([3, 4], [0, 0], [0, 0]), 5);
});

test('a closed line has an area and an inside, whichever way it runs', () => {
  assert.equal(areaOf(square), 100);
  assert.equal(areaOf([...square].reverse()), 100);
  assert.equal(isInside([5, 5], square), true);
  assert.equal(isInside([11, 5], square), false);
});

test('a closed line is cut at a box', () => {
  assert.equal(areaOf(cutRing(square, [5, -5, 20, 5])), 25);
  assert.deepEqual(cutRing(square, [20, 20, 30, 30]), []);
  assert.deepEqual(boxOf(cutRing(square, [2, 3, 6, 7])), [2, 3, 6, 7]);
});

test('a line is written in few characters and read again', () => {
  const line: Line = [
    [2741, -6372],
    [2746, -6375],
    [2746, -6375],
    [2758, -6367],
    [2758, -6367.4],
  ];
  const text = writeLine(line);
  assert.equal(text, '2741-6372 5-3 12 8');
  assert.deepEqual(readLine(text), [
    [2741, -6372],
    [2746, -6375],
    [2758, -6367],
  ]);
  assert.equal(toPath(text, true), 'M2741-6372l5-3 12 8z');
  assert.equal(toPath('5 6', false), 'M5 6');
});
