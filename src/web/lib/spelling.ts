// Finds the word that somebody meant. Few words are guessed: a wrong guess costs the reader more
// than an honest "nothing found".

/** The number of mistakes that is forgiven, by the length of the text. */
const allowed = (text: string) => (text.length < 4 ? 0 : text.length < 8 ? 1 : 2);

/** The candidate with the fewest mistakes, the first one of several. Nothing beyond the limit. */
export function closest(written: string, candidates: Iterable<string>): string | undefined {
  let best: string | undefined;
  let limit = allowed(written);
  if (!limit) return undefined;
  for (const candidate of candidates) {
    // People seldom miss the first letter, and "rice" is not "price".
    if (candidate[0] !== written[0]) continue;
    if (Math.abs(candidate.length - written.length) > limit) continue;
    const mistakes = mistakesWithin(written, candidate, limit);
    if (mistakes > limit || (best !== undefined && mistakes >= limit)) continue;
    [best, limit] = [candidate, mistakes];
    if (mistakes <= 1) break;
  }
  return best;
}

/**
 * How many letters have to be added, left out, replaced or swapped with their neighbour. Stops
 * early, with a number above the limit, when there are more than the limit.
 */
function mistakesWithin(a: string, b: string, limit: number): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const at = (cells: number[], index: number) => cells[index] ?? Infinity;
      let cost = Math.min(
        at(last, j) + 1,
        at(row, j - 1) + 1,
        at(last, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        cost = Math.min(cost, at(beforeLast, j - 2) + 1);
      row.push(cost);
    }
    if (Math.min(...row) > limit) return limit + 1;
    [beforeLast, last] = [last, row];
  }
  return last[b.length] ?? Infinity;
}

/** The pairs of letters in a text: "gas" has " g", "ga", "as" and "s ". */
export const pairsOf = (text: string): Set<string> => {
  const framed = ` ${text} `;
  return new Set(Array.from({ length: framed.length - 1 }, (_, at) => framed.slice(at, at + 2)));
};

/** How much two texts have in common, from 0 to 1, by their pairs of letters. */
export function likeness(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const pair of a) if (b.has(pair)) shared++;
  return (2 * shared) / (a.size + b.size);
}
