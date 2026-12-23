import assert from 'node:assert/strict';
import test from 'node:test';
import type { Position } from '../../../../../src/shared/types.ts';
import {
  areaPath,
  linePath,
  mapSize,
  project,
  viewBox,
} from '../../../../../src/web/components/map/projection.ts';

test('east is right, north is up, and Nigeria fits on the map', () => {
  const [lagosX, lagosY] = project([3.4, 6.5]);
  const [maiduguriX, maiduguriY] = project([13.2, 11.8]);
  assert.ok(maiduguriX > lagosX);
  assert.ok(maiduguriY < lagosY);
  // The western, eastern, northern and southern ends of the country.
  const ends: Position[] = [
    [2.67, 7.9],
    [14.68, 11.5],
    [13.6, 13.89],
    [6.1, 4.27],
  ];
  for (const [x, y] of ends.map(project)) {
    assert.ok(x > 0 && x < mapSize.width);
    assert.ok(y > 0 && y < mapSize.height);
  }
});

test('paths use one decimal, and areas close every ring', () => {
  const ring: Position[] = [
    [2.48, 14.02],
    [3.48, 14.02],
    [3.48, 13.02],
  ];
  assert.equal(linePath(ring), 'M17.0 9.0 L65.0 9.0 L65.0 57.0');
  assert.equal(areaPath([ring, ring]), `${linePath(ring)}Z ${linePath(ring)}Z`);
});

test('the view centres on a position without leaving the map', () => {
  const parts = (box: string) => box.split(' ').map(Number) as [number, number, number, number];
  assert.equal(viewBox(1), '0 0 632 507');
  assert.equal(viewBox(1, [3, 6]), '0 0 632 507');
  assert.deepEqual(parts(viewBox(2)), [158, 126.75, 316, 253.5]);

  const centre: Position = [8, 9];
  const [left, top, width, height] = parts(viewBox(2, centre));
  const [x, y] = project(centre);
  assert.ok(Math.abs(left + width / 2 - x) < 1e-9);
  assert.ok(Math.abs(top + height / 2 - y) < 1e-9);

  assert.deepEqual(parts(viewBox(2, [2.5, 14])), [0, 0, 316, 253.5]);
  assert.deepEqual(parts(viewBox(2, [15, 3])), [316, 253.5, 316, 253.5]);
});
