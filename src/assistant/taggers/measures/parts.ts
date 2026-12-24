// Words that occur in the names of measures and that no name took: "production", "petrol", "rigs".
import { rootOf } from '../../lexicon/roots.ts';
import { operationWords, smallWords, timeWords } from '../../lexicon/words.ts';
import type { Reading, Words } from './index.ts';
import type { MeasureNames } from './names.ts';

/**
 * "Export the figure for June", "which one should I use" and "I want to supply valves" say what the
 * visitor wants to do. No gas is exported, used or supplied there.
 */
const isRequest = (words: Words, index: number): boolean =>
  /^(export|import|use|supply|sell)$/.test(words.text(index)) &&
  !words.tokens[index + 1]?.gap.includes(',') &&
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
    // "Gas consumed" and "petrol price": only the use of other products is measured, and only the
    // price of crude oil.
    if (!tokens.some(words.isProduct) && around.some((at) => words.isProduct(at) && !isOwn(at)))
      return false;
    return [...tokens, ...around.filter(isOwn)].some((at) => names.clear.has(root(at)));
  };
  const joined = parts.filter((part) => !isAlone(part) && isKept(part));
  const covered = new Set(joined.flatMap((part) => part.tokens));
  const all = [
    ...named.filter((reading) => !isBare(reading) || !covered.has(reading.tokens[0] as number)),
    ...joined,
  ];
  return shareWords(shareProduct(joinProduction(all, words), words, names), words, names);
}

const produced = rootOf('production');
const traded = new Set(['exports', 'imports', 'sales', 'supply', 'consumption'].map(rootOf));

/**
 * "Petrol supply compared with imports" and "gas production and exports": the sentence is about one
 * product, so the second figure is about it as well. "Crude production and exports" names no other
 * figure, because crude oil exports are not measured. With several products, only what fits none of
 * them goes.
 */
function shareProduct(
  readings: readonly Reading[],
  words: Words,
  names: MeasureNames,
): readonly Reading[] {
  // "What does stock days mean for petrol": the word for the product says no more than this.
  const spent = new Set<Reading>();
  const result = readings.flatMap((reading): Reading[] => {
    const [at = 0] = reading.tokens;
    // "Domestic refineries" has two words of the name, and the product may stand before it.
    const isName = reading.tokens.length > 1 && !reading.tokens.some(words.isProduct);
    if (reading.by !== 'part' || !(isName || reading.tokens.every(words.isQuantity)))
      return [reading];
    const products = new Set(
      words.tokens
        .filter(({ index }) => words.isProduct(index) && words.sameSentence(index, at))
        .map(({ index }) => words.roots[index] as string),
    );
    if (products.has('crude')) products.delete('oil');
    if (!products.size) return [reading];
    const fitting = reading.ids.filter((id) =>
      [...products].some((product) => names.vocabulary.get(id)?.has(product)),
    );
    // "Oil in June, and production in July": what "oil" means is known.
    const same = readings.find(
      ({ by, ids }) =>
        words.roots[at] === produced &&
        by !== 'part' &&
        ids.length === 1 &&
        fitting.includes(ids[0] as string),
    );
    // "Petrol consumption and supply": of the two supplies of petrol, one has just this name.
    const [one = ''] = products;
    const root = words.roots[at] as string;
    const exact = (names.loose.get(one) ?? []).find(
      ({ id, roots }) =>
        fitting.includes(id) && traded.has(root) && roots.size === 2 && roots.has(root),
    );
    const only = same?.ids ?? (exact && [exact.id]);
    const ids = products.size === 1 && only ? only : fitting;
    if (!ids.length) return [];
    if (products.size > 1 || ids.length > 1) return [{ ...reading, ids }];
    const product = readings.find(
      (one) => one.by === 'part' && one !== reading && one.ids.includes(ids[0] as string),
    );
    const tokens = [...reading.tokens, ...(product && !spent.has(product) ? product.tokens : [])];
    if (product) spent.add(product);
    return [{ ids, tokens: tokens.sort((a, b) => a - b), by: 'loose' }];
  });
  return result.filter((reading) => !spent.has(reading));
}

/** "Petrol and diesel imports", "gas to power and industry": both have the other words as well. */
function shareWords(readings: readonly Reading[], words: Words, names: MeasureNames): Reading[] {
  const result = [...readings];
  for (const { tokens } of readings)
    for (const step of [-1, 1]) {
      // "Petrol, diesel and cooking gas supply": of the three words, two are only for cooking gas.
      const shared = tokens
        .slice(1)
        .map((_, at) => (step < 0 ? tokens.slice(at + 1) : tokens.slice(0, -1 - at)));
      let at = tokens.at(step < 0 ? 0 : -1) as number;
      while (shared.length) {
        const isJoined = /^(and|or)$/.test(words.text(at + step));
        if (!isJoined && !words.tokens[step < 0 ? at : at + 1]?.gap.includes(',')) break;
        at += isJoined ? 2 * step : step;
        const root = words.roots[at] as string;
        const name = shared
          .map((own) => new Set([root, ...own.map((index) => words.roots[index] as string)]))
          .flatMap((roots) =>
            (names.loose.get(root) ?? []).filter(
              (one) => one.roots.size === roots.size && [...roots].every((it) => one.roots.has(it)),
            ),
          )[0];
        const own = result.findIndex((reading) => reading.tokens.includes(at));
        if (own >= 0 && result[own]?.tokens.length !== 1) break;
        // The crude oil in "crude and gas exports" is not what is produced.
        const isOther =
          step < 0 &&
          [at, tokens[0] as number].every(words.isProduct) &&
          tokens.slice(1).some((index) => traded.has(words.roots[index] as string));
        if (own >= 0 && (name || isOther)) result.splice(own, 1);
        if (!name) break;
        result.push({ ids: [name.id], tokens: [at], by: 'loose' });
      }
    }
  return result;
}

/**
 * "How much oil does Shell produce", "petrol production": what is produced is named, so the word
 * for it is no measure of its own. It belongs to the product, next to it or anywhere with a verb.
 */
function joinProduction(readings: readonly Reading[], words: Words): readonly Reading[] {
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
