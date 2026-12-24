// Which states touch, and which have a coast. Both come from the lines that the map draws: two
// states share the lines between them, and the sea has no land behind the outer lines of a state.
import {
  boxOf,
  isIn,
  isInside,
  readLine,
  type Line,
  type Point,
} from '../../../shared/geometry.ts';
import { oncePer } from '../../../shared/once.ts';
import type { DeepReadonly, SiteData } from '../../../shared/types.ts';

type Ground = DeepReadonly<SiteData['ground']>;

/** A line that a state has the other way round is written as ~number. */
const lineNumber = (arc: number): number => (arc < 0 ? ~arc : arc);

const bordersOf = oncePer((ground: Ground) => {
  const neighbours = new Map(ground.states.map(({ id }) => [id, new Set<string>()] as const));
  const owners = new Map<number, string[]>();
  for (const { id, border } of ground.states)
    for (const line of new Set(border.flat().map(lineNumber)))
      owners.set(line, [...(owners.get(line) ?? []), id]);
  for (const states of owners.values())
    for (const state of states)
      for (const other of states) if (other !== state) neighbours.get(state)?.add(other);

  const lines = ground.arcs.map(readLine);
  const land = [
    ...ground.beyond.map(readLine),
    ...ground.states.flatMap(({ border }) =>
      border.map((ring) =>
        ring.flatMap((arc) => {
          const line = lines[lineNumber(arc)] ?? [];
          return arc < 0 ? [...line].reverse() : line;
        }),
      ),
    ),
  ].map((ring: Line) => ({ ring, box: boxOf(ring) }));
  const isLand = (point: Point) =>
    land.some(({ ring, box }) => isIn(box, point) && isInside(point, ring));
  // The coast of the country faces south, and y runs down.
  const step = ground.unitsPerDegree / 50;
  const coast = new Set<string>();
  for (const [line, [state, ...others]] of owners)
    if (state && !others.length && !coast.has(state))
      if (lines[line]?.some(([x, y]) => !isLand([x, y + step]))) coast.add(state);
  return { neighbours, coast };
});

/** The ids of the states that share a border with this one. */
export const neighboursOf = (ground: Ground, state: string): readonly string[] => [
  ...(bordersOf(ground).neighbours.get(state) ?? []),
];

export const hasCoast = (ground: Ground, state: string): boolean =>
  bordersOf(ground).coast.has(state);
