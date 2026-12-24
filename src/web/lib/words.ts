// How the site search reads words, in a question and in the texts of the site alike: without
// capitals, accents, signs and the "s" of a plural.

/** Lower-case words without accents and signs, with one space between them. */
export function simplify(text: string): string {
  return (wordsOf(text) ?? []).map(singular).join(' ');
}

function wordsOf(text: string): string[] | null {
  // The worker reads every text of the site when it starts, and all but a few have only these
  // signs. This way is several times as fast as the one for every script.
  if (/^[\0-\x7f‘’“”–—…₦]*$/.test(text))
    return text
      .toLowerCase()
      .replace(/['’]/g, '')
      .match(/[a-z0-9]+/g);
  const plain = text.normalize('NFKD').replace(/[\p{Mark}'’]/gu, '');
  return plain.toLowerCase().match(/[\p{L}\p{N}]+/gu);
}

function singular(word: string): string {
  // Most words end here.
  if (word.length < 4 || !word.endsWith('s') || /[^s]ss$|us$|is$/.test(word)) return word;
  return word.replace(/ies$/, 'y').replace(/s$/, '');
}

/** Words that say nothing about what is wanted. */
const fillers = new Set(
  'a about all an and any are at be been between by can come could did do does find for from get give go had has have how i in into is it its list many me much my need of on or our please should show tell than that the their then there this to want was we were what when where which who will with would you your'.split(
    ' ',
  ),
);

/** The words that say what is wanted, or all of them when none does. */
export function tellingWords(words: readonly string[]): string[] {
  const telling = words.filter((word) => !fillers.has(word));
  return [...new Set(telling.length ? telling : words)];
}

/** True when a word of a text is one that was looked for, or begins with one. */
export function isWanted(word: string, wanted: readonly string[]): boolean {
  const simple = simplify(word);
  // "in" is no part of "independent": two letters have to be the whole word.
  return wanted.some((item) => (item.length > 2 ? simple.startsWith(item) : simple === item));
}

/** A text in pieces. The words that were looked for stand in pieces of their own. */
export function markWords(
  text: string,
  wanted: readonly string[],
): { text: string; wanted: boolean }[] {
  const pieces: { text: string; wanted: boolean }[] = [];
  let rest = 0;
  for (const { 0: word, index } of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{Mark}'’]*/gu)) {
    if (!isWanted(word, wanted)) continue;
    if (index > rest) pieces.push({ text: text.slice(rest, index), wanted: false });
    pieces.push({ text: word, wanted: true });
    rest = index + word.length;
  }
  if (rest < text.length) pieces.push({ text: text.slice(rest), wanted: false });
  return pieces;
}
