// Reads misspelt words. Careful on purpose: a wrong guess gives a figure for another question.

/** The number of mistakes allowed in a word, by its length. Short words are never corrected. */
const allowed = (word: string) => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/**
 * The words that are closest to a misspelt one, when they are close enough. More than one result
 * means that nobody can tell which is meant.
 */
export function closestWords(word: string, vocabulary: Vocabulary): string[] {
  const limit = allowed(word);
  if (!limit || !/^\p{L}+$/u.test(word)) return [];
  let best = limit;
  let found: string[] = [];
  for (const candidate of vocabulary.near(word, limit)) {
    const distance = distanceWithin(word, candidate, best);
    if (distance > best) continue;
    if (distance < best) found = [];
    best = distance;
    found.push(candidate);
  }
  return found.sort();
}

/** The words that a misspelt one may stand for, sorted by first letter and length. */
export class Vocabulary {
  readonly #groups = new Map<string, string[]>();

  constructor(words: Iterable<string>) {
    for (const word of new Set(words)) {
      // Too short to be told apart, or not a word: "ob3".
      if (word.length < 4 || !/^\p{L}+$/u.test(word)) continue;
      const key = `${word[0]}${word.length}`;
      const group = this.#groups.get(key);
      if (group) group.push(word);
      else this.#groups.set(key, [word]);
    }
  }

  /**
   * Words of about the same length that start with the same letter. People seldom miss the first
   * letter, and without this rule "rice" would be read as "price". "Jnue" and "ujne" swap letters,
   * so the second letter counts as well.
   */
  *near(word: string, limit: number): Generator<string> {
    for (const letter of new Set(word.slice(0, 2)))
      for (let length = word.length - limit; length <= word.length + limit; length++)
        for (const candidate of this.#groups.get(`${letter}${length}`) ?? [])
          if (letter === word[0] || candidate[1] === word[0]) yield candidate;
  }
}

/**
 * How many letters have to be added, left out, replaced or swapped with their neighbour. Stops
 * early and returns a number above the limit when it is more than the limit.
 */
export function distanceWithin(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let cost = Math.min(
        (last[j] as number) + 1,
        (row[j - 1] as number) + 1,
        (last[j - 1] as number) + (same ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        cost = Math.min(cost, (beforeLast[j - 2] as number) + 1);
      row.push(cost);
      least = Math.min(least, cost);
    }
    if (least > limit) return limit + 1;
    beforeLast = last;
    last = row;
  }
  return last[b.length] as number;
}
