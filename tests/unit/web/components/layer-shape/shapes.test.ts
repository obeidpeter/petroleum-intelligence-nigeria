import assert from 'node:assert/strict';
import test from 'node:test';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { importModule } from '../../../../../scripts/lib/bundle.ts';
import {
  isApproximate,
  shapePaths,
  shapeState,
  statusNames,
  type AssetStatus,
} from '../../../../../src/web/components/layer-shape/shapes.ts';

const { LayerMark } = await importModule<
  typeof import('../../../../../src/web/components/layer-shape/layer-shape.tsx')
>('src/web/components/layer-shape/layer-shape.tsx');

test('only what runs is filled, and a status that nobody states is not the same as "stopped"', () => {
  const states = (Object.keys(statusNames) as AssetStatus[]).map((status) => [
    status,
    shapeState(status),
  ]);
  assert.deepEqual(Object.fromEntries(states), {
    operating: 'running',
    commissioning: 'stopped',
    'under-construction': 'stopped',
    rehabilitation: 'stopped',
    planned: 'stopped',
    idle: 'stopped',
    'not-stated': 'unknown',
  });
});

test('a mark is drawn full, open or with a dot, and with a ring for an area', () => {
  const drawn = (props: Parameters<typeof LayerMark>[0]) => {
    const html = renderToString(h(LayerMark, props));
    const count = (pattern: RegExp) => html.match(pattern)?.length ?? 0;
    return [
      count(/<path[^>]* class="layer-shape-full"/g),
      count(/<path[^>]* class="layer-shape-open"/g),
      count(/<circle[^>]* class="layer-shape-full"/g),
      count(/class="layer-shape-ring"/g),
    ];
  };
  for (const shape of Object.keys(shapePaths) as (keyof typeof shapePaths)[]) {
    assert.deepEqual(drawn({ shape, state: 'running' }), [1, 0, 0, 0], shape);
    assert.deepEqual(drawn({ shape, state: 'stopped' }), [0, 1, 0, 0], shape);
    assert.deepEqual(drawn({ shape, state: 'unknown' }), [0, 1, 1, 0], shape);
    assert.deepEqual(drawn({ shape, state: 'running', approximate: true }), [1, 0, 0, 1], shape);
    assert.deepEqual(drawn({ shape, state: 'unknown', approximate: true }), [0, 1, 1, 1], shape);
  }
});

test('a mark is approximate when it stands for an area', () => {
  assert.equal(isApproximate('region'), true);
  assert.equal(isApproximate('locality'), false);
  assert.equal(isApproximate('site'), false);
});

test('every shape fits into the ring of an approximate position', () => {
  for (const [shape, path] of Object.entries(shapePaths)) {
    if (shape === 'circle') continue; // Drawn with arcs, and its radius is 5.6.
    for (const [x, y] of corners(path))
      assert.ok(Math.hypot(x, y) <= 8.5, `${shape} reaches ${x} ${y}`);
  }
});

/** The corners of a path of M, L, H, V and Z. */
function corners(path: string): [number, number][] {
  let [x, y] = [0, 0];
  const found: [number, number][] = [];
  for (const [, command, numbers = ''] of path.matchAll(/([MLHV])([^MLHVZ]*)/g)) {
    const values = numbers.match(/-?[\d.]+/g)?.map(Number) ?? [];
    if (command === 'H') x = values[0] ?? NaN;
    else if (command === 'V') y = values[0] ?? NaN;
    else [x, y] = [values[0] ?? NaN, values[1] ?? NaN];
    found.push([x, y]);
  }
  return found;
}
