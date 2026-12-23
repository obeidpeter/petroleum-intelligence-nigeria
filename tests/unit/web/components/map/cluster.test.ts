// Every facility can be reached at every zoom, by pointer, by finger and by keyboard.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  gaps,
  gather,
  nextTowards,
  shareOnePoint,
  viewOfMembers,
  type Gathering,
  type Group,
  type Placed,
} from '../../../../../src/web/components/map/cluster.ts';
import { toScreen, type Size, type View } from '../../../../../src/web/components/map/view.ts';
import { content, fourTimes, scalesFor, sizes } from './content.ts';

const { places } = content;
const gatherings: Gathering[] = [
  { gap: gaps.mouse, text: 1 },
  { gap: gaps.finger, text: 1 },
  { gap: gaps.finger, text: 2 },
];
const idsOf = (groups: readonly Group[]) =>
  groups.flatMap(({ members }) => members.map(({ record }) => record.id));

test('at every scale each facility is in one mark, and no mark covers another', () => {
  for (const all of [places, fourTimes])
    for (const gathering of gatherings)
      for (const scale of scalesFor(sizes[1] as Size)) {
        const groups = gather(all, scale, gathering);
        assert.deepEqual(idsOf(groups).sort(), all.map(({ record }) => record.id).sort());
        groups.forEach((group, index) => {
          for (const other of groups.slice(index + 1)) {
            const away = Math.hypot(group.x - other.x, group.y - other.y) * scale;
            assert.ok(away >= group.radius + other.radius, `two marks meet at ${scale}`);
          }
        });
      }
});

/** The marks at each scale, worked out once. */
function atScales(all: readonly Placed[], gathering: Gathering) {
  const known = new Map<number, Group[]>();
  return (scale: number): Group[] => {
    const groups = known.get(scale) ?? gather(all, scale, gathering);
    known.set(scale, groups);
    return groups;
  };
}

/**
 * Presses the mark of a facility until it stands alone or in a list, and gives the number of
 * presses. Each one has to zoom in, and to leave the facility where a short drag reaches it.
 */
function pressTo(
  place: Placed,
  marksAt: (scale: number) => Group[],
  start: number,
  size: Size,
  gathering: Gathering,
): number {
  const markOf = (scale: number) => {
    const group = marksAt(scale).find(({ members }) => members.includes(place));
    assert.ok(group, place.record.id);
    return group;
  };
  let view: View = { x: place.x, y: place.y, scale: start };
  for (let presses = 1; presses < 15; presses++) {
    const group = markOf(view.scale);
    if (group.members.length === 1) return presses;
    const next = viewOfMembers(group, view, size, gathering);
    if (!next) return presses;
    assert.ok(next.scale > view.scale, `${place.record.id}: a press has to zoom in`);
    view = next;
    const [x, y] = toScreen(view, size, [place.x, place.y]);
    const [outX, outY] = [Math.abs(x / size.width - 0.5), Math.abs(y / size.height - 0.5)];
    assert.ok(outX < 1 && outY < 1, `${place.record.id} is far out of view after a press`);
  }
  return Infinity;
}

test('a few presses lead to every facility, from every scale and on every size of map', (t) => {
  let most = 0;
  for (const gathering of gatherings) {
    const marksAt = atScales(places, gathering);
    for (const size of sizes)
      for (const scale of scalesFor(size))
        for (const place of places) {
          const presses = pressTo(place, marksAt, scale, size, gathering);
          assert.ok(presses <= 8, `${place.record.id} from ${scale}: ${presses}`);
          most = Math.max(most, presses);
        }
  }
  t.diagnostic(`${most} presses at most`);
});

test('the same holds for four times as many', () => {
  const size = sizes[1] as Size;
  const [scale = 0] = scalesFor(size);
  const gathering = gatherings[1] as Gathering;
  const marksAt = atScales(fourTimes, gathering);
  for (const place of fourTimes)
    assert.ok(pressTo(place, marksAt, scale, size, gathering) <= 10, place.record.id);
});

test('facilities at one point never come apart, so a press lists them', () => {
  const [first] = places as [Placed];
  const twins = [first, { ...first, record: { ...first.record, id: 'twin' } }];
  const [group] = gather(twins, 2000, gatherings[0] as Gathering) as [Group];
  assert.equal(group.members.length, 2);
  assert.ok(shareOnePoint(group.members));
  const view = { x: first.x, y: first.y, scale: 400 };
  assert.equal(
    viewOfMembers(group, view, { width: 800, height: 600 }, { gap: 27, text: 1 }),
    undefined,
  );
});

test('a chosen facility has a mark of its own at its place, and the others stay beside it', () => {
  for (const chosen of places) {
    const gathering = { gap: gaps.mouse, text: 1, chosen: chosen.record.id };
    for (const scale of [60, 420, 2400]) {
      const groups = gather(places, scale, gathering);
      assert.equal(idsOf(groups).length, places.length);
      const [own, ...more] = groups.filter(({ isChosen }) => isChosen);
      assert.deepEqual([own?.members, more], [[chosen], []]);
      assert.deepEqual([own?.x, own?.y], [chosen.x, chosen.y]);
      for (const group of groups) {
        if (group === own || !own) continue;
        const away = Math.hypot(group.x - own.x, group.y - own.y) * scale;
        assert.ok(away >= group.radius + own.radius, `${chosen.record.id} is covered at ${scale}`);
      }
    }
  }
});

test('arrow keys lead from any mark to every other one', () => {
  for (const scale of [60, 180, 500, 2400]) {
    const groups = gather(places, scale, gatherings[0] as Gathering);
    const [first] = groups as [Group];
    const reached = new Set([first]);
    const open = [first];
    for (let from = open.pop(); from; from = open.pop())
      for (const direction of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const next = nextTowards(groups, [from.x, from.y], direction, scale);
        if (!next || reached.has(next)) continue;
        reached.add(next);
        open.push(next);
      }
    assert.equal(reached.size, groups.length, `at ${scale}`);
  }
});
