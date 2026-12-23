import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bringIn,
  clamp,
  drawEdge,
  fit,
  largestScale,
  readPlace,
  scaleBar,
  toMap,
  toPlace,
  toPoint,
  toScreen,
  viewBox,
  viewNames,
  writePlace,
  zoomAt,
  type Point,
  type View,
} from '../../../../../src/web/components/map/view.ts';

const size = { width: 800, height: 500 };
const view: View = { x: 7, y: -6, scale: 200 };
const isNear = ([x, y]: Point, [otherX, otherY]: Point, by = 1e-6) =>
  assert.ok(Math.hypot(x - otherX, y - otherY) < by, `${x},${y} and ${otherX},${otherY}`);

test('a place on the map and on the screen are the same both ways', () => {
  isNear(toMap(view, size, toScreen(view, size, [7.3, -5.2])), [7.3, -5.2]);
  isNear(toPlace(toPoint([7.05, 4.62])), [7.05, 4.62]);
  assert.deepEqual(toScreen(view, size, [7, -6]), [400, 250]);
});

test('each named part of the map fits into its view', () => {
  for (const { id } of viewNames) {
    const box = viewBox(id);
    const shown = fit(box, size);
    for (const corner of [
      [box[0], box[1]],
      [box[2], box[3]],
    ] as const) {
      const [x, y] = toScreen(shown, size, corner);
      assert.ok(x >= 13 && y >= 13 && x <= size.width - 13 && y <= size.height - 13, id);
    }
  }
});

test('a zoom keeps the place under the pointer, also where the scale ends', () => {
  const at: Point = [120, 430];
  const place = toMap(view, size, at);
  for (const factor of [0.8, 1.6, 100]) {
    const next = zoomAt(view, size, factor, at);
    isNear(toScreen(next, size, place), at);
    assert.ok(next.scale <= largestScale);
  }
});

test('the map cannot be moved away from the country', () => {
  const far = clamp({ x: 90, y: 40, scale: 0.01 }, size);
  assert.ok(far.x < 17 && far.y < 0 && far.scale > 10);
  assert.deepEqual(clamp(view, size), view);
});

test('a mark outside the view comes in, and one inside moves nothing', () => {
  assert.deepEqual(bringIn(view, size, [7.2, -6.1]), view);
  const [x, y] = toScreen(bringIn(view, size, [12, -9]), size, [12, -9]);
  assert.ok(x > 0 && x < size.width && y > 0 && y < size.height);
});

test('the address holds the place and the scale, and nothing else is read from it', () => {
  const text = writePlace(view);
  const again = readPlace(text);
  assert.ok(again);
  isNear([again.x, again.y], [view.x, view.y], 0.001);
  assert.equal(again.scale, view.scale);
  assert.equal(writePlace(again), text);
  for (const wrong of [
    '',
    '7',
    '7,5',
    '7,5,0',
    '70,5,200',
    '-7,5,200',
    '7,5,200,1',
    '7,5,2e3',
    '7,5,NaN',
    ' 7,5,200',
    '7.05.1,5,200',
  ])
    assert.equal(readPlace(wrong), undefined, wrong);
});

test('the bar has a round distance and its true length', () => {
  const { km, length } = scaleBar(111.2, 130);
  assert.deepEqual([km, length], [100, 100]);
  for (const scale of [40, 90, 420, 2400]) assert.ok(scaleBar(scale, 120).length <= 120);
});

test('the edge has a block for each step of degrees, and says east and west', () => {
  const { across, down, labels } = drawEdge(view, size);
  for (const spans of [across, down]) {
    assert.ok(spans.length > 2);
    const sorted = spans.toSorted((a, b) => a[0] - b[0]);
    sorted.slice(1).forEach(([start], index) => assert.ok(start > (sorted[index]?.[1] ?? 0)));
  }
  assert.ok(labels.some(({ side, text }) => side === 'top' && /^\d+(\.\d+)?°E$/.test(text)));
  assert.ok(labels.some(({ side, text }) => side === 'left' && /^\d+(\.\d+)?°N$/.test(text)));
  const west = drawEdge({ x: 0, y: 1, scale: 60 }, size).labels.map(({ text }) => text);
  assert.ok(west.some((text) => /^\d+°W$/.test(text)));
  assert.ok(west.some((text) => /^\d+°S$/.test(text)));
  assert.ok(west.every((text) => !text.includes('-')));
});
