import { wordFamilies } from './synonyms.ts';
import { figureWords, quantityWords } from './words.ts';

const families = new Map(
  wordFamilies.flatMap((family) => {
    const [root = '', ...others] = family.split(' ');
    return [root, ...others].map((word) => [word, root] as const);
  }),
);

/**
 * What a word has in common with its other forms: "refineries" and "refinery", "sold" and "sales".
 * Only for comparing two words. The result need not be a word itself.
 */
export const rootOf = (word: string): string => families.get(word) ?? singular(word);

/** Whether a word says what happens to a product, such as "production" or "sold". */
export const isActivity = (word: string): boolean =>
  families.has(word) && families.get(word) !== 'domestic';

/** Whether a word says what is measured about a product: "produced", "stock", "figure". */
export const namesQuantity = (word: string): boolean =>
  isActivity(word) || quantityWords.has(word) || figureWords.has(word);

function singular(word: string): string {
  if (word.length < 4 || !word.endsWith('s') || /(ss|us|is)$/.test(word)) return word;
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  return word.slice(0, /(sh|ch|x|z|ss)es$/.test(word) ? -2 : -1);
}

/** A word and what is left of it without a common ending: "drilled" and "drill". */
export function basesOf(word: string): string[] {
  const stem = /^(.{3,}?)(?:s|es|ed|ing|ly|er|est)$/.exec(word)?.[1];
  if (!stem) return [word];
  const single = /(.)\1$/.test(stem) ? [stem.slice(0, -1)] : [];
  return [word, rootOf(word), stem, `${stem}e`, `${stem}y`, ...single];
}
