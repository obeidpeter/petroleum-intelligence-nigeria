import assert from 'node:assert/strict';
import test from 'node:test';
import { doMeet } from '../../../../../src/shared/geometry.ts';
import { gaps, gather } from '../../../../../src/web/components/map/cluster.ts';
import { freeDegrees, placeNames, wrap } from '../../../../../src/web/components/map/labels.ts';
import { estimateText } from '../../../../../src/web/components/map/text-width.ts';
import {
  drawEdge,
  fit,
  toMap,
  toScreen,
  viewBox,
  type Box,
  type Point,
  type Size,
  type View,
} from '../../../../../src/web/components/map/view.ts';
import { content, scalesFor, sizes } from './content.ts';

const { ground, places } = content;
const chosen = places[0]?.record.id;

function label(view: View, size: Size, text: number) {
  const groups = gather(places, view.scale, { gap: gaps.mouse, text, chosen });
  const names = placeNames({
    ground,
    view,
    size,
    groups,
    measure: estimateText,
    text,
    edge: 6,
    withLeads: true,
  });
  return { groups, ...names };
}
const views = sizes.flatMap((size) =>
  scalesFor(size)
    .filter((_, index) => index % 2 === 0)
    .flatMap((scale) =>
      [viewBox('nigeria'), viewBox('delta'), viewBox('lagos')].map(
        ([left, top, right, bottom]) => ({
          size,
          view: { x: (left + right) / 2, y: (top + bottom) / 2, scale },
        }),
      ),
    ),
);

test('no name lies over another name or over a mark', () => {
  for (const text of [1, 2])
    for (const { size, view } of views) {
      const { groups, names } = label(view, size, text);
      const boxes = names.map(({ x, y, lines }): Box => {
        const half = Math.max(...lines.map((line) => estimateText(line, 12 * text))) / 2 - 1;
        return [x - half, y - 9 * text, x + half, y + (lines.length - 1) * 14 * text];
      });
      boxes.forEach((box, index) => {
        const name = `${names[index]?.lines.join(' ')} at ${view.scale}`;
        assert.ok(
          boxes.slice(index + 1).every((other) => !doMeet(box, other)),
          name,
        );
        for (const group of groups) {
          const [x, y] = toScreen(view, size, [group.x, group.y]);
          const mark: Box = [x - 7, y - 7, x + 7, y + 7];
          assert.ok(!doMeet(box, mark), `${name} lies over a mark`);
        }
        assert.ok(box[0] > 0 && box[1] > 0 && box[2] < size.width && box[3] < size.height, name);
      });
    }
});

/** The map of the whole country on the page of the map, at 1440, 1280, 1024 and 390 pixels. */
const pageSizes: Size[] = [
  { width: 750, height: 732 },
  { width: 592, height: 700 },
  { width: 440, height: 580 },
  { width: 390, height: 228 },
];
const pageViews = pageSizes.flatMap((size) =>
  [viewBox('nigeria'), viewBox('coast')].map((box) => ({ size, view: fit(box, size, 6) })),
);

test('the name of a state lies on that state, and not on the one beside it', () => {
  for (const text of [1, 2])
    for (const { size, view } of [...pageViews, ...views])
      for (const { kind, x, y, lines } of label(view, size, text).names) {
        const shape = ground.states.find(({ name }) => name === lines.join(' '));
        if (kind !== 'state' || !shape) continue;
        lines.forEach((line, index) => {
          const half = estimateText(line, 12 * text) / 2;
          // Four pixels above the base line is the middle of a small letter.
          const middle = y + (index * 14 - 4) * text;
          const points = Array.from({ length: 21 }, (_, step): Point => [
            x - half + (half * step) / 10,
            middle,
          ]);
          const own = points.filter((point) => shape.has(toMap(view, size, point))).length;
          const place = `${own} of 21 points of ${line} at ${size.width}, ${view.scale}`;
          // Out at sea a thin line leads to the state.
          const isAtSea = points.every((point) => !ground.isLand(toMap(view, size, point)));
          assert.ok(own >= 15 || isAtSea, place);
        });
      }
});

test('each state in view has its name on the map or in the list below it', () => {
  for (const { size, view } of views) {
    const { names, missing } = label(view, size, 1);
    const written = names
      .filter(({ kind }) => kind === 'state')
      .map(({ lines }) => lines.join(' '));
    for (const state of ground.states) {
      const [x, y] = toScreen(view, size, state.at);
      const isInView = x > 0 && y > 0 && x < size.width && y < size.height;
      const count = [...written, ...missing].filter((name) => name === state.name).length;
      assert.ok(isInView ? count === 1 : count <= 1, `${state.name}, ${count} at ${view.scale}`);
    }
  }
});

test('the plate with the name of the chosen record stays inside the map', () => {
  for (const { record, x, y } of places) {
    const size = { width: 350, height: 300 };
    const view = { x, y, scale: 420 };
    const { plate } = placeNames({
      ground,
      view,
      size,
      groups: gather(places, view.scale, { gap: gaps.finger, text: 1, chosen: record.id }),
      measure: estimateText,
      text: 1,
      edge: 6,
    });
    assert.ok(plate, record.name);
    assert.ok(plate.x > 6 && plate.y > 6, record.name);
    assert.ok(plate.x + plate.width < size.width - 6, record.name);
    assert.ok(plate.y + plate.height < size.height - 6, record.name);
  }
});

test('degrees are written where nothing else is', () => {
  const size = { width: 760, height: 700 };
  const view = { x: 7, y: -6, scale: 100 };
  const { labels } = drawEdge(view, size);
  const free = freeDegrees(labels, [], size, estimateText, 1);
  assert.ok(free.length > 3);
  assert.deepEqual(freeDegrees(labels, [[0, 0, 760, 700]], size, estimateText, 1), []);
});

test('a long name takes two lines, and is cut only when these are too short', () => {
  const width = (text: string) => text.length;
  assert.deepEqual(wrap('Short', 10, width), ['Short']);
  assert.deepEqual(wrap('One two three four', 10, width), ['One two', 'three four']);
  const cut = wrap('Unbelievably longwordsinside', 10, width);
  assert.equal(cut.length, 2);
  assert.ok(cut.every((line) => line.length <= 10 && line.endsWith('…')));
});
