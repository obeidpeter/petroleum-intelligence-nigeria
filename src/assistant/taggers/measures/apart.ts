// Words away from the name of a product that decide which measure is meant: who publishes a figure,
// an amount of money, and "total" before "fuel".
import type { Context, Question } from '../../contract.ts';
import { rootOf } from '../../lexicon/roots.ts';
import { costing } from '../judgement.ts';
import { range } from '../span.ts';
import { unique } from '../../../shared/unique.ts';
import type { Reading, Words } from './index.ts';
import type { MeasureNames } from './names.ts';

export function decideApart(
  readings: readonly Reading[],
  words: Words,
  names: MeasureNames,
  q: Question,
  ctx: Context,
): Reading[] {
  const published = fromPublisher(readings, words, names, q, ctx);
  return allFuels(inMoney(published, words, names, ctx), words, names, ctx);
}

const rootsOf = (tokens: readonly number[], words: Words) =>
  tokens.map((at) => words.roots[at] ?? '');

/**
 * "Crude oil production in 2022 from the Central Bank figures", "CBN crude for June": the measure
 * with the publisher in its name, "Central Bank crude production". Not when the question names a
 * second publisher, because then it sets the two against each other.
 */
function fromPublisher(
  readings: readonly Reading[],
  words: Words,
  names: MeasureNames,
  q: Question,
  { lexicon, measures, data }: Context,
): readonly Reading[] {
  const [publisher, ...others] = lexicon.find(q, ['body']);
  if (!publisher || others.length) return readings;
  const { start, end } = publisher;
  let first = start - Number(words.text(start - 1) === 'the') - 1;
  if (words.text(first) === 'to' && words.text(first - 1) === 'according') first--;
  const isSaid = /^(from|by|per|according)$/.test(words.text(first));
  const own = range(start, end).map(words.text).join(' ');
  const last = /^(figures?|data|numbers|statistics|records)$/.test(words.text(end)) ? end + 1 : end;
  return readings.map((reading) => {
    const { ids, tokens, by } = reading;
    const roots = [
      ...rootsOf(tokens, words),
      ...(tokens.some(words.isQuantity) ? [] : [rootOf('production')]),
    ];
    const variant = lexicon.entries('measure').find(({ id, words: name }) => {
      const rest = name.join(' ').startsWith(`${own} `) ? name.slice(publisher.end - start) : [];
      return (
        rest.length > 0 &&
        measures.get(id)?.measure.secondary &&
        rest.every((word) => roots.includes(rootOf(word))) &&
        roots.every((root) => names.vocabulary.get(id)?.has(root))
      );
    });
    if (by === 'part' || ids.length > 1 || tokens.includes(start)) return reading;
    // The figure is from this publisher anyway: "petrol imports according to NMDPRA".
    const source = measures.get(ids[0] ?? '')?.measure.sources[0];
    const isOwn = data.sources.some(
      (it) => it.id === source && publisher.entries.some(({ id }) => id === it.publisherId),
    );
    if (!variant && !(isOwn && isSaid)) return reading;
    // "Central Bank crude figures"
    const isBefore = tokens[0] === end;
    if (!isSaid && !isBefore) return reading;
    const all = new Set([...tokens, ...range(isSaid ? first : start, isBefore ? end : last)]);
    return {
      ids: variant ? [variant.id] : ids,
      tokens: [...all].sort((a, b) => a - b),
      by: 'loose',
    };
  });
}

/**
 * "How many months was oil above $100", "the price of a barrel of oil": an amount of money and a
 * barrel make it the price. The name of a grade, "Bonny Light in October 2026", has no other figure.
 */
function inMoney(
  readings: readonly Reading[],
  words: Words,
  names: MeasureNames,
  { measures }: Context,
): readonly Reading[] {
  const { tokens: all, text, isQuantity, isProduct } = words;
  const has = (word: RegExp) => all.some((token) => word.test(token.text));
  const hasQuantity = all.some(
    ({ index }) => isQuantity(index) && !/^(prices?|costs?|sells?)$/.test(text(index)),
  );
  if (hasQuantity) return readings;
  /** "The price of", "does a barrel of oil cost", "what does it sell for". */
  const worth = all.flatMap(({ index }) =>
    /^(prices?|costs?|worth)$/.test(text(index))
      ? index
      : /^(sell|go)s?$/.test(text(index).replace('goes', 'go')) && text(index + 1) === 'for'
        ? [index, index + 1]
        : [],
  );
  const isWorth = worth.length > 0 || (has(/^much$/) && has(/^(is|was|for)$/));
  const isMoney = has(costing);
  const isTimed = has(/^((19|20)\d\d|compar\w+)$/);
  const isTaken = (index: number) => readings.some((it) => !it.bare && it.tokens.includes(index));
  const price = rootOf('price');
  const found = (names.loose.get(price) ?? []).flatMap(({ id, roots }): Reading[] => {
    const tokens = [...roots]
      .flatMap((root) => (root === price ? [] : words.roots.indexOf(root)))
      .sort((a, b) => a - b);
    const [start = -1] = tokens;
    const end = start + tokens.length;
    if (measures.get(id)?.measure.quantity !== 'price' || start < 0) return [];
    if (tokens.at(-1) !== end - 1) return [];
    const phrase = (from: number, to: number) => range(from, to).map(text).join(' ');
    const barrel = /barrel of$/.test(phrase(start - 2, start))
      ? range(start - 2, start)
      : /^(a|per) barrel$/.test(phrase(end, end + 2))
        ? range(end, end + 2)
        : [];
    if (barrel.length && isWorth)
      return [{ ids: [id], tokens: [...barrel, ...tokens, ...worth], by: 'loose' }];
    const isGrade = !tokens.some(isProduct);
    const isAsked =
      isMoney ||
      has(/^dollars$/) ||
      (isGrade &&
        (/how much (is|was)$/.test(phrase(start - 3, start)) ||
          (isTimed && !/^(much|many)$/.test(text(start - 1)))));
    return isAsked && !worth.length && (isMoney || !tokens.some(isTaken))
      ? [{ ids: [id], tokens, by: 'loose' }]
      : [];
  });
  const [best] = found.sort((a, b) => b.tokens.length - a.tokens.length);
  if (!best) return readings;
  const tokens = unique(best.tokens).sort((a, b) => a - b);
  return [
    ...readings.filter((it) => !it.tokens.some((index) => tokens.includes(index))),
    { ...best, tokens },
  ];
}

/** "Fuel imports" are those of petrol. "Total fuel imports" could be those of every fuel. */
function allFuels(
  readings: readonly Reading[],
  words: Words,
  names: MeasureNames,
  { measures }: Context,
): Reading[] {
  const groupOf = (id = '') => measures.get(id)?.measure.group;
  return readings.map((reading) => {
    const at = reading.tokens.find((token) => words.text(token) === 'fuel') ?? 0;
    const [quantity] = reading.tokens.filter((token) => token > at && words.isQuantity(token));
    if (!/^(total|all|every|overall|combined)$/.test(words.text(at - 1)) || !quantity)
      return reading;
    const group = groupOf(reading.ids[0]);
    const ids = (names.offered.get(words.roots[quantity] ?? '') ?? []).filter(
      (id) => groupOf(id) === group,
    );
    return ids.length > 1 ? { ids, tokens: reading.tokens, by: 'part' } : reading;
  });
}
