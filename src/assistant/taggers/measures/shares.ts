import type { Context } from '../../contract.ts';
import { isOfWhole, isPartOfWhole } from '../requests.ts';
import { range } from '../span.ts';
import type { Reading, Words } from './index.ts';

/** "Shares" is missing, because it means stocks. */
export const shareWords: ReadonlySet<string> = new Set([
  'share',
  'proportion',
  'fraction',
  'percentage',
  'percent',
]);
/** These also ask for a change in percent, so they need "of" after them. */
const needsOf = new Set(['fraction', 'percentage', 'percent']);

/**
 * Finds the derived measures that are a share, from their two parts: "what share of gas production
 * was sold domestically" names the whole and the part. One part is enough next to the word itself:
 * "condensate share".
 */
export function findShares(readings: Reading[], words: Words, { measures }: Context): Reading[] {
  const shares = [...measures.values()].flatMap(({ measure: { id, formula } }) =>
    formula?.kind === 'share' ? [{ id, ...formula }] : [],
  );
  let result = readings.toSorted((a, b) => (a.tokens[0] as number) - (b.tokens[0] as number));

  words.tokens.forEach(({ text }, at) => {
    const hasOf = words.text(at + 1) === 'of';
    if (!shareWords.has(text) || (needsOf.has(text) && !hasOf)) return;
    if (!isPartOfWhole(words.tokens, at)) return;
    // A name that has the word in it is complete.
    if (result.some((reading) => reading.tokens.includes(at))) return;
    const own = result.filter((reading) => words.sameSentence(at, reading.tokens[0] as number));
    const before = own.findLast((reading) => (reading.tokens.at(-1) as number) < at);
    const [after, next] = own.filter((reading) => (reading.tokens[0] as number) > at);
    const isNextTo = {
      before: before?.tokens.at(-1) === at - 1,
      after: hasOf && after?.tokens[0] === at + 2,
    };

    const hasVerbBetween = (a: Reading | undefined, b: Reading | undefined) =>
      a !== undefined &&
      b !== undefined &&
      range(a.tokens.at(-1) as number, b.tokens[0] as number).some(words.isVerb);
    const names = (reading: Reading | undefined, id: string) => reading?.ids.includes(id) ?? false;
    // The part and the whole. The word right before "share" is the closest: "domestic share of
    // gas". Then what comes after it: "share of gas ... sold domestically".
    const pairs: [part: Reading | undefined, whole: Reading | undefined][] = [
      [isNextTo.before ? before : undefined, after],
      [next, after],
      // "The percentage of gas that is sold locally" is above, and this is "of condensate in oil".
      [after, hasVerbBetween(after, next) ? undefined : next],
      [before, after],
    ];
    const both = pairs.flatMap(([part, whole]) =>
      shares
        .filter((share) => names(part, share.part) && names(whole, share.whole))
        .map(({ id }) => ({ id, readings: [part, whole] as Reading[] })),
    );
    // Only the part, next to the words: "condensate share", "share of condensate". It has to be
    // named in full, because "share of production" could be the share of anything.
    const isClear = (reading: Reading | undefined) =>
      reading !== undefined &&
      reading.by !== 'part' &&
      reading.ids.length === 1 &&
      // "What percentage of domestic gas is produced" is a share of it, not its own share.
      !isOfWhole(words.tokens, at, (reading.tokens.at(-1) as number) + 1);
    // "The share of domestic gas sales in gas utilised" is not that in all gas.
    const isInOther = (whole: string) =>
      own.some((reading) => {
        const [start = 0] = reading.tokens;
        return start > at && words.text(start - 1) === 'in' && !names(reading, whole);
      });
    const one = [isNextTo.before ? before : undefined, isNextTo.after ? after : undefined].flatMap(
      (part) =>
        shares
          .filter(
            (share) =>
              isClear(part) && names(part, share.part) && !(hasOf && isInOther(share.whole)),
          )
          .map(({ id }) => ({ id, readings: [part as Reading] })),
    );
    const found = both[0] ?? one[0];
    if (!found) return;
    const tokens = [
      at,
      ...(hasOf ? [at + 1] : []),
      ...found.readings.flatMap((item) => item.tokens),
    ];
    result = [
      ...result.filter((reading) => !found.readings.includes(reading)),
      { ids: [found.id], tokens: tokens.sort((a, b) => a - b), by: 'loose' as const },
    ].sort((a, b) => (a.tokens[0] as number) - (b.tokens[0] as number));
  });
  return withTheirParts(result, words, shares);
}

/** "Share of condensate in oil production": the name of the share, and then the whole again. */
function withTheirParts(
  readings: readonly Reading[],
  words: Words,
  shares: readonly { id: string; part: string; whole: string }[],
): Reading[] {
  const result: Reading[] = [];
  for (const reading of readings) {
    const before = result.at(-1);
    const [end = 0, start = 0] = [before?.tokens.at(-1), reading.tokens[0]];
    const belongs = (a: Reading | undefined, b: Reading) => {
      const share = shares.find(({ id }) => a?.ids.join() === id);
      return share !== undefined && b.ids.some((id) => id === share.part || id === share.whole);
    };
    if (
      before &&
      (belongs(before, reading) || belongs(reading, before)) &&
      range(end + 1, start).every((at) => words.isPassable(at) && !words.isVerb(at))
    ) {
      if (belongs(reading, before)) before.ids = reading.ids;
      before.tokens = [...before.tokens, ...reading.tokens];
      before.by = 'loose';
    } else result.push(reading);
  }
  return result;
}
