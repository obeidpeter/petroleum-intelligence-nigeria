// Words that occur in the names of measures and that no name took: "production", "petrol", "rigs".
import { operationWords, smallWords, timeWords } from '../../lexicon/words.ts';
import type { Reading, Words } from './index.ts';
import type { MeasureNames } from './names.ts';

/**
 * "Export the figure for June", "which one should I use" and "I want to supply valves" say what the
 * visitor wants to do. No gas is exported, used or supplied there.
 */
const isRequest = (words: Words, index: number): boolean =>
  /^(export|import|use|supply|sell)$/.test(words.text(index)) &&
  (index === 0 || /^(i|you|to)$/.test(words.text(index - 1)));

/**
 * Words that occur in names of measures and were not used yet: "production" alone, or "petrol". They
 * stand for every measure with that word, so that the visitor can be asked which one is meant. A
 * bare product next to such a word belongs to it: "cooking gas" is not gas production.
 */
export function addPartsOfNames(
  readings: readonly Reading[],
  words: Words,
  names: MeasureNames,
): Reading[] {
  const isBare = (reading: Reading) => reading.bare && reading.tokens.length === 1;
  // An id that nothing was added to, such as "domestic", is a part of a name like any other.
  const named = readings.filter((reading) => reading.by !== 'id');
  const taken = new Set(
    named.filter((reading) => !isBare(reading)).flatMap((reading) => reading.tokens),
  );
  const bare = new Set(named.filter(isBare).flatMap((reading) => reading.tokens));
  const parts: Reading[] = [];
  words.tokens.forEach(({ text }, index) => {
    const isOrdinary = [smallWords, operationWords, timeWords].some((list) => list.has(text));
    if (taken.has(index) || isOrdinary || isRequest(words, index)) return;
    const root = words.roots[index] as string;
    const ids = names.offered.get(root);
    if (!ids) return;
    const before = parts.at(-1);
    const both =
      before?.tokens.at(-1) === index - 1 ? ids.filter((id) => before.ids.includes(id)) : [];
    if (before && both.length) {
      before.ids = both;
      before.tokens.push(index);
    } else parts.push({ ids: [...ids], tokens: [index], by: 'part' });
  });
  // A bare product without such a neighbour stays what it is.
  const isAlone = ({ tokens }: Reading) => tokens.length === 1 && bare.has(tokens[0] as number);
  const isKept = ({ ids, tokens }: Reading) => {
    const around = [(tokens[0] as number) - 1, (tokens.at(-1) as number) + 1];
    const root = (at: number) => words.roots[at] ?? '';
    const isOwn = (at: number) => ids.some((id) => names.vocabulary.get(id)?.has(root(at)));
    // "Gas consumed": only the use of other products is measured.
    if (around.some((at) => bare.has(at) && !isOwn(at))) return false;
    return [...tokens, ...around.filter(isOwn)].some((at) => names.clear.has(root(at)));
  };
  const joined = parts.filter((part) => !isAlone(part) && isKept(part));
  const covered = new Set(joined.flatMap((part) => part.tokens));
  return joinProduction(
    [
      ...named.filter((reading) => !isBare(reading) || !covered.has(reading.tokens[0] as number)),
      ...joined,
    ],
    words,
  );
}

/**
 * "How much oil does Shell produce", "petrol production": what is produced is named, so the word
 * for it is no measure of its own. It belongs to the product, next to it or anywhere with a verb.
 */
function joinProduction(readings: readonly Reading[], words: Words): Reading[] {
  const result = [...readings];
  for (const own of readings) {
    const [at = 0, ...others] = own.tokens;
    const isVerb = /^produc(e|es|ed|ing)$/.test(words.text(at));
    if (own.by !== 'part' || others.length) continue;
    if (!isVerb && !/^(output|production)$/.test(words.text(at))) continue;
    // "The output of diesel"
    const nearest = words.text(at + 1) === 'of' ? 2 : 1;
    const far = ({ tokens }: Reading) => Math.min(...tokens.map((token) => Math.abs(token - at)));
    const [product] = result
      .filter(
        (item) =>
          item !== own &&
          words.sameSentence(at, item.tokens[0] as number) &&
          (isVerb || far(item) <= nearest) &&
          (item.by === 'part' || item.ids.some((id) => own.ids.includes(id))),
      )
      .sort((a, b) => far(a) - far(b));
    if (!product) continue;
    result.splice(result.indexOf(own), 1);
    result[result.indexOf(product)] = {
      ...product,
      tokens: [...product.tokens, at].sort((a, b) => a - b),
    };
  }
  return result;
}
