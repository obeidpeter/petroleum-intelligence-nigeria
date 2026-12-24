// What the measures tagger prepares once from the names of all measures.
import { oncePer } from '../../../shared/once.ts';
import type { Context } from '../../contract.ts';
import { rootOf } from '../../lexicon/roots.ts';
import { bareProducts } from '../../lexicon/synonyms.ts';
import { measureWords } from '../../lexicon/names.ts';
import { linkingWords, smallWords } from '../../lexicon/words.ts';
import { unique } from '../../../shared/unique.ts';

/** A name as a set of words, for finding it in another order. */
export interface LooseName {
  id: string;
  roots: ReadonlySet<string>;
}

export interface MeasureNames {
  /** The names of two or more words, by each word in them. */
  loose: ReadonlyMap<string, readonly LooseName[]>;
  /** For each measure, every word that is part of one of its names. */
  vocabulary: ReadonlyMap<string, ReadonlySet<string>>;
  /**
   * The measures to offer for a word that occurs in their names, in order. Shares are left out,
   * because they have too many words in them.
   */
  offered: ReadonlyMap<string, readonly string[]>;
  /**
   * The words of names that speak of a figure. The others need one of these beside them: "working
   * rigs" are rigs, and nothing measures a refinery that is "working".
   */
  clear: ReadonlySet<string>;
  /** Measures by product words that stand for one on their own, such as "oil". */
  bare: ReadonlyMap<string, readonly string[]>;
  /** Puts ids in the order to offer them, and leaves out secondary ones when others are there. */
  sort(ids: Iterable<string>): string[];
}

/** What comes after one of these is not part of the measure: "crude oil excluding condensate". */
export const excludingWords: ReadonlySet<string> = new Set([
  'excluding',
  'exclude',
  'without',
  'except',
  'minus',
  'not',
]);
/** Both sides belong to the measure: "crude plus condensate". */
export const includingWords: ReadonlySet<string> = new Set(['including', 'plus', 'with']);

export const measureNames = oncePer(({ lexicon, measures }: Context): MeasureNames => {
  const loose = new Map<string, LooseName[]>();
  const vocabulary = new Map<string, Set<string>>();
  const byName = new Map<string, string[]>();
  const seen = new Set<string>();

  for (const { id, words } of lexicon.entries('measure')) {
    // Such a name is only found as it is written. None of these words is taken for a part of a
    // name elsewhere: in "crude oil excluding June" the word must stop the answer.
    const joint = words.findIndex((word) => excludingWords.has(word) || includingWords.has(word));
    const named = excludingWords.has(words[joint] ?? '') ? words.slice(0, joint) : words;
    const roots = new Set(
      named
        .filter(
          (word) =>
            // "Gas to power plants" is a figure, and "gas power plants" are not.
            word === 'to' ||
            (!smallWords.has(word) && !linkingWords.has(word) && !includingWords.has(word)),
        )
        .map(rootOf),
    );
    const own = vocabulary.get(id) ?? new Set();
    vocabulary.set(id, own);
    for (const root of roots) own.add(root);

    const name = words.join(' ');
    byName.set(name, [...(byName.get(name) ?? []), id]);

    const key = `${id}:${[...roots].sort().join(' ')}`;
    // "Oil and condensate" is a name only when the words stand like that. "How much of the oil is
    // condensate" asks for something else.
    if (roots.size < 2 || seen.has(key) || words.includes('and') || joint >= 0) continue;
    seen.add(key);
    for (const root of roots) loose.set(root, [...(loose.get(root) ?? []), { id, roots }]);
  }

  const order = new Map(
    [...measures.values()]
      .map(({ measure }) => measure)
      .sort(
        (a, b) =>
          Number(a.secondary) - Number(b.secondary) ||
          Number(b.display?.kpi ?? false) - Number(a.display?.kpi ?? false) ||
          a.order - b.order,
      )
      .map(({ id }, index) => [id, index]),
  );
  const isSecondary = (id: string) => measures.get(id)?.measure.secondary ?? false;
  const sort = (ids: Iterable<string>) => {
    const all = unique(ids).sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    const main = all.filter((id) => !isSecondary(id));
    return main.length ? main : all;
  };

  const bare = new Map(
    Object.entries(bareProducts).flatMap(([word, name]) => {
      const ids = byName.get(name);
      return ids ? [[word, sort(ids)] as const] : [];
    }),
  );
  const clear = new Set([...measureWords(lexicon)].map(rootOf));
  // A refinery is a place first, and the light of "Bonny Light" is not a product.
  for (const { words } of lexicon.entries('layer')) clear.delete(rootOf(words.join(' ')));
  for (const word of ['use', 'received', 'delivered', 'count', 'light']) clear.delete(word);
  const byWord = new Map<string, string[]>();
  for (const [id, own] of vocabulary)
    if (measures.get(id)?.measure.quantity !== 'share')
      for (const root of own) byWord.set(root, [...(byWord.get(root) ?? []), id]);
  const offered = new Map([...byWord].map(([root, ids]) => [root, sort(ids)]));
  return { loose, vocabulary, offered, clear, bare, sort };
});
