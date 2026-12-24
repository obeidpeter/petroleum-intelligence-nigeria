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

/** The states that have each line. */
const ownersOf = oncePer((ground: Ground) => {
  const owners = new Map<number, string[]>();
  for (const { id, border } of ground.states)
    for (const line of new Set(border.flat().map(lineNumber)))
      owners.set(line, [...(owners.get(line) ?? []), id]);
  return owners;
});

const neighbours = oncePer((ground: Ground) => {
  const all = new Map(ground.states.map(({ id }) => [id, new Set<string>()] as const));
  for (const states of ownersOf(ground).values())
    for (const state of states)
      for (const other of states) if (other !== state) all.get(state)?.add(other);
  return all;
});

/** The ids of the states that share a border with this one. */
export const neighboursOf = (ground: Ground, state: string): readonly string[] => [
  ...(neighbours(ground).get(state) ?? []),
];

const landOf = oncePer((ground: Ground) => {
  const lines = ground.arcs.map(readLine);
  const rings = [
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
    rings.some(({ ring, box }) => isIn(box, point) && isInside(point, ring));
  return { lines, isLand };
});

const coasts = oncePer((ground: Ground) => {
  // The coast of the country faces south, and y runs down.
  const step = ground.unitsPerDegree / 50;
  const known = new Map<string, boolean>();
  return (state: string): boolean => {
    const found =
      known.get(state) ??
      // Most states have only lines that they share, and are done here.
      [...ownersOf(ground)]
        .filter(([, owners]) => owners.length === 1 && owners[0] === state)
        .some(([line]) => {
          const { lines, isLand } = landOf(ground);
          return lines[line]?.some(([x, y]) => !isLand([x, y + step])) ?? false;
        });
    known.set(state, found);
    return found;
  };
});

export const hasCoast = (ground: Ground, state: string): boolean => coasts(ground)(state);
