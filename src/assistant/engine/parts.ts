// Which measure is a part of another, and which ones may be added up. Two figures have a sum only
// when they are different parts of the same whole, as the balances in data/balances/ and the
// formulas in src/shared/measures.ts say. Petrol imports and gas flared have none.
import type { Entity } from '../../shared/types.ts';
import type { Context } from '../contract.ts';
import { unique } from '../../shared/unique.ts';

/** What something is made up of. */
export interface Composition {
  whole: string;
  parts: readonly string[];
  /** What the balance says of itself: "Associated and non-associated gas make up gross gas". */
  title?: string;
  /** The months in which the source's own total is not the sum of the parts, and why. */
  exceptions: Entity.Balance['exceptions'];
}

type Given = Pick<Context, 'data' | 'measures'>;

/** Every way in which a measure is made up of others: gross gas by use, and by kind of gas. */
export const compositionsOf = (whole: string, ctx: Given): Composition[] =>
  compositions(ctx).filter((item) => item.whole === whole);

/** Condensate is the combined figure minus crude oil, so the two of them make up the whole. */
export const formulas = ({ measures }: Pick<Context, 'measures'>): Composition[] =>
  [...measures.values()].flatMap(({ measure: { id, formula } }) =>
    formula?.kind === 'difference'
      ? [{ whole: formula.from, parts: [formula.minus, id], exceptions: [] }]
      : [],
  );

function compositions({ data, measures }: Given): Composition[] {
  const balances = data.balances.map(({ total, parts, title, exceptions }) => ({
    whole: total,
    parts,
    title,
    exceptions,
  }));
  return [...formulas({ measures }), ...balances].filter(({ whole, parts }) =>
    [whole, ...parts].every((id) => measures.has(id)),
  );
}

/** Whether one measure is included in another: crude oil in oil and condensate. */
export function isPartOf(part: string, whole: string, ctx: Given): boolean {
  if (part === whole) return false;
  const stored = ctx.measures.get(part)?.measure.partOf;
  const wholes = [
    ...(stored === undefined ? [] : [stored]),
    ...compositions(ctx)
      .filter(({ parts }) => parts.includes(part))
      .map((item) => item.whole),
  ];
  return wholes.some((id) => id === whole || isPartOf(id, whole, ctx));
}

export interface Whole {
  /** The smallest measure that includes all of them. */
  whole: string;
  /** They are all of its parts, so their sum is the whole. */
  isComplete: boolean;
  exceptions: Composition['exceptions'];
}

/**
 * What these measures are parts of, when none of them includes or overlaps another. Undefined when
 * they must not be added up.
 */
export function wholeOf(ids: readonly string[], ctx: Given): Whole | undefined {
  const all = compositions(ctx);
  const isIn = (id: string, whole: string) => id === whole || isPartOf(id, whole, ctx);
  const areApart = (a: string, b: string) =>
    all.some(({ parts }) =>
      parts.some((x) => isIn(a, x) && parts.some((y) => y !== x && isIn(b, y))),
    );
  if (ids.length < 2 || ids.some((a, at) => ids.slice(at + 1).some((b) => !areApart(a, b))))
    return undefined;
  const common = unique(all.map(({ whole }) => whole)).filter((whole) =>
    ids.every((id) => isPartOf(id, whole, ctx)),
  );
  const whole = common.find((id) => !common.some((other) => isPartOf(other, id, ctx)));
  if (whole === undefined) return undefined;
  const used: Composition[] = [];
  const covers = (id: string): boolean =>
    ids.includes(id) ||
    all.some((item) => {
      if (item.whole !== id || !item.parts.every(covers)) return false;
      used.push(item);
      return true;
    });
  const isComplete = covers(whole);
  return {
    whole,
    isComplete,
    exceptions: isComplete ? used.flatMap((item) => item.exceptions) : [],
  };
}
