// What the measures tagger prepares once from the names of all measures.
import { oncePer } from '../../../shared/once.ts';
import type { Context } from '../../contract.ts';
import { rootOf } from '../../lexicon/roots.ts';
import { bareProducts } from '../../lexicon/synonyms.ts';
import { ignorableWords, linkingWords } from '../../lexicon/words.ts';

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
  /** Measures to offer for a word that occurs in their names. Shares have too many words in them. */
  offered: ReadonlySet<string>;
  /** Measures by product words that stand for one on their own, such as "oil". */
  bare: ReadonlyMap<string, readonly string[]>;
  /** Puts ids in the order to offer them, and leaves out secondary ones when others are there. */
  sort(ids: Iterable<string>): string[];
}

export const measureNames = oncePer(({ lexicon, measures }: Context): MeasureNames => {
  const loose = new Map<string, LooseName[]>();
  const vocabulary = new Map<string, Set<string>>();
  const byName = new Map<string, string[]>();
  const seen = new Set<string>();

  for (const { id, words } of lexicon.entries('measure')) {
    const roots = new Set(
      words.filter((word) => !ignorableWords.has(word) && !linkingWords.has(word)).map(rootOf),
    );
    const own = vocabulary.get(id) ?? new Set();
    vocabulary.set(id, own);
    for (const root of roots) own.add(root);

    const name = words.join(' ');
    byName.set(name, [...(byName.get(name) ?? []), id]);

    const key = `${id}:${[...roots].sort().join(' ')}`;
    // "Oil and condensate" is a name only when the words stand like that. "How much of the oil is
    // condensate" asks for something else.
    if (roots.size < 2 || seen.has(key) || words.includes('and')) continue;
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
    const all = [...new Set(ids)].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    const main = all.filter((id) => !isSecondary(id));
    return main.length ? main : all;
  };

  const bare = new Map(
    Object.entries(bareProducts).flatMap(([word, name]) => {
      const ids = byName.get(name);
      return ids ? [[word, sort(ids)] as const] : [];
    }),
  );
  const offered = new Set(
    [...measures.values()]
      .filter(({ measure }) => measure.quantity !== 'share')
      .map(({ measure }) => measure.id),
  );
  return { loose, vocabulary, offered, bare, sort };
});
