// Cuts texts of the records to the length that a list, a title or a description has room for.

/** Points that end no sentence: "U.S. Geological Survey", "No. 6", "e.g. diesel". */
const abbreviation =
  /(?:^|[\s(])(?:\p{Lu}|(?:\p{Lu}\.)+\p{Lu}|Nos?|St|Dr|Mr|Mrs|Ltd|e\.g|i\.e|cf)\.$/u;

/** The first sentence of a text, with its full stop. */
export function firstSentence(text: string): string {
  for (const { index, 0: end } of text.matchAll(/[.?!][”"’)]?(?=\s+[\p{Lu}\p{N}“"‘(])/gu)) {
    const sentence = text.slice(0, index + end.length);
    if (!abbreviation.test(sentence)) return sentence;
  }
  return text;
}

/** Beginnings of a sentence that nobody understands without the sentence before it. */
const pointsBack =
  /^(?:And|Both|But|Either|He|It|Its|Neither|Nor|Or|Otherwise|She|So|Such|That|Their|Then|These|They|This|Those)\b/;

/**
 * A long text of a record in paragraphs of about `most` characters. Each ends with a sentence, so
 * nothing is lost and nothing changes but the line. A sentence that starts with "It" or "This"
 * keeps the one before it.
 */
export function paragraphsOf(text: string, most = 380): string[] {
  const paragraphs: string[][] = [];
  let rest = text.trim();
  while (rest) {
    const sentence = firstSentence(rest);
    rest = rest.slice(sentence.length).trim();
    const last = paragraphs.at(-1);
    const length = (last ?? []).join(' ').length + sentence.length;
    if (!last) paragraphs.push([sentence]);
    else if (length < most) last.push(sentence);
    else if (!pointsBack.test(sentence)) paragraphs.push([sentence]);
    else {
      let start = last.length - 1;
      while (start > 0 && pointsBack.test(last[start] ?? '')) start -= 1;
      if (start > 0) paragraphs.push([...last.splice(start), sentence]);
      else if (length < most * 1.5) last.push(sentence);
      else paragraphs.push([sentence]);
    }
  }
  return paragraphs.map((sentences) => sentences.join(' '));
}

/** The first characters of a text. An emoji is one, and the rest of a long text costs no time. */
export const firstCharacters = (text: string, most: number): string =>
  [...text.slice(0, most * 2)].slice(0, most).join('');

/** The text itself when it is short enough. Otherwise it ends after a whole word, with "…". */
export function shorten(text: string, most: number): string {
  if (text.length <= most) return text;
  const cut = text.slice(0, most);
  const end = cut.lastIndexOf(' ');
  return `${cut.slice(0, end > most / 2 ? end : most - 1).replace(/[\s,;:.(–-]+$/, '')}…`;
}

/** As much of a text as fits into the description of a page. */
export const toDescription = (text: string): string => shorten(text, 160);

/** The name of a record with the first of the endings that fits into the title of a page. */
export function toTitle(name: string, ...endings: readonly string[]): string {
  const ending = endings.find((item) => name.length + item.length <= 65) ?? '';
  return shorten(name + ending, 65);
}
