// Gathers the marks that would cover each other. The groups depend on the scale and never on the
// part of the map that is in view, so nothing changes under the reader's hand while the map moves.
import { boxOf } from '../../../shared/geometry.ts';
import type { MapRecord } from '../../../shared/map-records.ts';
import { fit, largestScale, widen, type Point, type Size, type View } from './view.ts';

/** A facility with its place on the map, in degrees. */
export interface Placed {
  record: MapRecord;
  x: number;
  y: number;
}

/** One mark, or a ring with a number that stands for several. */
export interface Group {
  /** Where it is drawn. A ring stands in the middle of its members. */
  x: number;
  y: number;
  /** In pixels, without the line round it. */
  radius: number;
  members: Placed[];
  isChosen: boolean;
}

export interface Gathering {
  /** Marks that are closer than this many pixels become one. */
  gap: number;
  /** The text size of the reader: 1 for 16 pixels. */
  text: number;
  /** The id of the record that the reader chose. It always has a mark of its own. */
  chosen?: string | undefined;
}

/** For a mouse, for a finger or a small map, and for a picture that nobody can press. */
export const gaps = { mouse: 27, finger: 38, still: 22 } as const;

/** Room for the chosen mark. */
const chosenRadius = 14;

export const isArea = ({ record }: Placed): boolean => record.precision === 'region';

const radiusOf = (members: readonly Placed[], text: number): number => {
  const [first] = members;
  if (members.length === 1) return first && isArea(first) ? 11 : 8;
  return (members.length > 99 ? 17 : members.length > 9 ? 14 : 12.5) * text;
};

interface Draft {
  x: number;
  y: number;
  members: Placed[];
}

export function gather(
  places: readonly Placed[],
  scale: number,
  { gap, text, chosen }: Gathering,
): Group[] {
  // In pixels from here to the end.
  const drafts: Draft[] = [];
  let own: Placed | undefined;
  for (const place of places) {
    if (place.record.id === chosen) {
      own = place;
      continue;
    }
    const [x, y] = [place.x * scale, place.y * scale];
    const near = drafts.find((draft) => Math.hypot(draft.x - x, draft.y - y) < gap);
    if (near) join(near, { x, y, members: [place] });
    else drafts.push({ x, y, members: [place] });
  }
  const radius = ({ members }: Draft) => radiusOf(members, text);
  const doTouch = (a: Draft, b: Draft) =>
    Math.hypot(a.x - b.x, a.y - b.y) < radius(a) + radius(b) + 3;

  mergeAll(drafts, doTouch);
  if (own) {
    // The others step aside, and may touch each other then.
    const middle: Point = [own.x * scale, own.y * scale];
    for (let turn = 0; turn < 4; turn++) {
      for (const draft of drafts) stepAside(draft, middle, chosenRadius + 4 + radius(draft));
      if (!mergeAll(drafts, doTouch)) break;
    }
  }
  return [
    ...drafts.map((draft) => ({
      x: draft.x / scale,
      y: draft.y / scale,
      radius: radius(draft),
      members: draft.members,
      isChosen: false,
    })),
    ...(own ? [{ x: own.x, y: own.y, radius: chosenRadius, members: [own], isChosen: true }] : []),
  ].sort((a, b) => a.y - b.y || a.x - b.x);
}

function join(into: Draft, { x, y, members }: Draft) {
  const all = into.members.length + members.length;
  into.x += ((x - into.x) * members.length) / all;
  into.y += ((y - into.y) * members.length) / all;
  into.members.push(...members);
}

/** Joins the drafts that touch, until none does. True when there were any. */
function mergeAll(drafts: Draft[], doTouch: (a: Draft, b: Draft) => boolean): boolean {
  let found = false;
  for (let again = true; again;) {
    again = false;
    for (let index = 0; index < drafts.length; index++) {
      const draft = drafts[index] as Draft;
      for (let other = drafts.length - 1; other > index; other--) {
        const next = drafts[other] as Draft;
        if (!doTouch(draft, next)) continue;
        join(draft, next);
        drafts.splice(other, 1);
        again = found = true;
      }
    }
  }
  return found;
}

function stepAside(draft: Draft, [x, y]: Point, distance: number) {
  const [dx, dy] = [draft.x - x, draft.y - y];
  const away = Math.hypot(dx, dy);
  if (away >= distance) return;
  // Something at the same point goes up and to the left, where the name of the mark is not.
  const [towardsX, towardsY] = away < 0.5 ? [-0.8, -0.6] : [dx / away, dy / away];
  draft.x = x + towardsX * distance;
  draft.y = y + towardsY * distance;
}

/**
 * The view in which the members of a ring come apart. Undefined when they stay together at the
 * largest scale as well: then only a list can tell them apart.
 */
export function viewOfMembers(
  { members }: Group,
  view: View,
  size: Size,
  { gap, text }: Gathering,
): View | undefined {
  const isApart = (scale: number) => gather(members, scale, { gap, text }).length > 1;
  if (view.scale >= largestScale || !isApart(largestScale)) return undefined;
  const box = boxOf(members.map((member): Point => [member.x, member.y]));
  const room = Math.min(60, size.width / 5, size.height / 5);
  const { x, y, scale: fitting } = fit(widen(box, 0.004), size, room);
  // On a small map they can fit and still be one ring. A clear step closer parts them.
  let scale = fitting > view.scale * 1.5 ? fitting : view.scale * 2;
  while (scale < largestScale && !isApart(scale)) scale *= 1.25;
  return { x, y, scale: Math.min(scale, largestScale) };
}

/** True when the members have one position on record, and not only places close to each other. */
export const shareOnePoint = (members: readonly Placed[]): boolean =>
  members.every(({ x, y }) => x === members[0]?.x && y === members[0]?.y);

// ---------- From mark to mark with the keyboard ----------

/**
 * The next mark in a direction, such as [1, 0] for the right: near, and not far to the side. All
 * marks count, also those outside the view.
 */
export function nextTowards(
  groups: readonly Group[],
  from: Point,
  [towardsX, towardsY]: Point,
  scale: number,
): Group | undefined {
  let best: Group | undefined;
  let least = Infinity;
  for (const group of groups) {
    const [dx, dy] = [(group.x - from[0]) * scale, (group.y - from[1]) * scale];
    const along = dx * towardsX + dy * towardsY;
    const aside = Math.abs(dx * towardsY) + Math.abs(dy * towardsX);
    if (along > 2 && along + aside * 2 < least) [best, least] = [group, along + aside * 2];
  }
  return best;
}
