// What the last weekly look found, kept inside its text, so that the next one can say what changed.
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { date } from '../../src/data/schema.ts';

export type Part = 'due' | 'links' | 'releases';

/** One thing that is wrong or due. */
export interface Item {
  /** The command that found it. */
  part: Part;
  /** Names it from week to week. */
  key: string;
  label: string;
  /** Completes the sentence that starts with the label: "is dead". */
  status: string;
  /** Too common to report one by one, such as a site that did not answer. */
  isQuiet?: true;
}

export interface StateItem extends Item {
  /** The first day of this status. */
  since: string;
}

export interface State {
  /** The day of the look. */
  on: string;
  items: StateItem[];
}

export type Settled = Omit<Item, 'part'>;

export interface Changes {
  added: Settled[];
  moved: (Settled & { before: string })[];
  settled: Settled[];
}

/** What a command found last time stays as it was when the command did not finish. */
export function compareStates(
  items: Item[],
  previous: State | undefined,
  { today, missing }: { today: string; missing: readonly Part[] },
): { state: State; changes: Changes } {
  const before = new Map(previous?.items.map((item) => [item.key, item]));
  const kept = previous?.items.filter(({ part }) => missing.includes(part)) ?? [];
  const now = items.map((item): StateItem => {
    const last = before.get(item.key);
    return { ...item, since: last?.status === item.status ? last.since : today };
  });
  const keys = new Set([...now, ...kept].map(({ key }) => key));
  return {
    state: { on: today, items: [...now, ...kept] },
    changes: {
      added: now.filter(({ key }) => !before.has(key)),
      moved: now.flatMap((item) => {
        const last = before.get(item.key);
        return last && last.status !== item.status ? [{ ...item, before: last.status }] : [];
      }),
      settled: previous?.items.filter(({ key }) => !keys.has(key)) ?? [],
    },
  };
}

// ---------- In the text ----------

const mark = 'weekly-look-state';
/** An issue holds 65,536 characters. */
const longestState = 20_000;

/** A comment that GitHub does not show. It is packed, so nothing in it can end the comment. */
export function writeState(state: State): string {
  const packed = deflateRawSync(JSON.stringify(state)).toString('base64');
  return packed.length > longestState ? '' : `<!-- ${mark} ${packed} -->`;
}

/** Undefined when the text holds no state, or one that somebody has damaged. */
export function readState(text: string): State | undefined {
  const packed = new RegExp(`<!-- ${mark} ([A-Za-z0-9+/=]+) -->`).exec(text)?.[1];
  if (!packed) return undefined;
  try {
    const json = inflateRawSync(Buffer.from(packed, 'base64'), { maxOutputLength: 2_000_000 });
    const state = JSON.parse(json.toString('utf8')) as State;
    const isDay = (day: unknown) => date.safeParse(day).success;
    const isItem = ({ part, key, label, status, since }: StateItem) =>
      ['due', 'links', 'releases'].includes(part) &&
      [key, label, status].every((value) => typeof value === 'string') &&
      isDay(since);
    return isDay(state.on) && state.items.every(isItem) ? state : undefined;
  } catch {
    return undefined;
  }
}
