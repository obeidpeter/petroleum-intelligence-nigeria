import { meaningfulSigns } from '../lexicon/synonyms.ts';

/** Text in one plain form, with the place in the original of every character. */
export interface Plain {
  text: string;
  /** For each character of the text, where its original starts and ends. */
  starts: readonly number[];
  ends: readonly number[];
}

/** Signs with several forms on keyboards and phones. */
const signs: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '‛': "'",
  '`': "'",
  '´': "'",
  ʼ: "'",
  '“': '"',
  '”': '"',
  '„': '"',
  '«': '"',
  '»': '"',
  '‐': '-',
  '‑': '-',
  '‒': '-',
  '–': '-',
  '—': '-',
  '―': '-',
  '−': '-',
  '⁄': '/',
  '∕': '/',
};

/**
 * Lower case, without accents, with one kind of quote, dash and space. Invisible characters are
 * left out. One character of the original can become several or none.
 */
export function toPlain(original: string): Plain {
  // Names in the data and most questions need nothing but lower case.
  if (/^[ -~]*$/.test(original)) {
    const starts = Array.from({ length: original.length }, (_, index) => index);
    return { text: original.toLowerCase(), starts, ends: starts.map((index) => index + 1) };
  }
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  // A letter and the accents after it belong together, and so do the two halves of a flag.
  for (const { 0: cluster, index } of original.matchAll(/\p{RI}{2}|\P{M}\p{M}*|\p{M}+/gu)) {
    const plain = plainOf(cluster);
    text += plain;
    for (let count = 0; count < plain.length; count++) {
      starts.push(index);
      ends.push(index + cluster.length);
    }
  }
  return { text, starts, ends };
}

function plainOf(cluster: string): string {
  if (/^[!-~]$/.test(cluster)) return cluster.toLowerCase();
  const sign = signs[cluster];
  if (sign) return sign;
  // "≠" would lose its stroke, and be read as "=".
  if (meaningfulSigns.test(cluster)) return cluster.replace(/\p{M}/gu, '');
  const plain = cluster
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[\p{Z}\p{Cc}]/gu, ' ');
  // One sign that stands for a whole sentence is no word of a question.
  return plain.length > 3 ? cluster : plain;
}
