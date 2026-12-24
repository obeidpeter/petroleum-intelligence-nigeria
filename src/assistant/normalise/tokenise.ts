import type { Token } from '../contract.ts';
import { attachedUnits, contractions, meaningfulSigns, signWords } from '../lexicon/synonyms.ts';
import { toPlain } from './plain.ts';

const nairaLetter = /(?<![\p{L}\p{N}])n(?=\d)/u;

/**
 * In this order: the N of "N2.5m" and "N200,000", which stands for naira, initials with dots
 * ("D.P.R."), a number ("1,687.71"), a word with letters or digits and any apostrophes in it, and a
 * sign that says something.
 */
const pieces = new RegExp(
  [
    nairaLetter,
    /(?<![\p{L}\p{N}])\p{L}(?:\.\p{L})+(?![\p{L}\p{N}])\.?/u,
    /(?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.\d+)?/,
    /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/u,
    /[%&+]/,
    meaningfulSigns,
  ]
    .map(({ source }) => source)
    .join('|'),
  'gu',
);

interface Piece {
  text: string;
  start: number;
  end: number;
}

/** Splits a text into words. Hyphens and slashes split too, and `gap` keeps them. */
export function tokenise(original: string): Token[] {
  const plain = toPlain(original);
  const tokens: Token[] = [];
  let end = 0;

  /** Adds the words that one piece of the text stands for. */
  const add = (piece: Piece, words: readonly string[], possessive = false) => {
    const start = plain.starts[piece.start] as number;
    const stop = plain.ends[piece.end - 1] as number;
    const surface = original.slice(start, stop);
    const gap = plain.text.slice(end, piece.start).replace(/[^-/,.;:()?!'"]/g, '');
    end = piece.end;
    words.forEach((text, index) => {
      const value = /^\d/.test(text) ? Number(text.replaceAll(',', '')) : NaN;
      tokens.push({
        index: tokens.length,
        text: Number.isNaN(value) ? text : text.replaceAll(',', ''),
        surface,
        start,
        end: stop,
        gap: index ? '' : gap,
        ...(Number.isNaN(value) ? {} : { number: value }),
        capitalised: /^\p{Lu}/u.test(surface),
        possessive: possessive && index === words.length - 1,
      });
    });
  };

  for (const piece of joinDigitsAndLetters(plain.text)) {
    const { text } = piece;
    const isNaira = text === 'n' && /^\d/.test(plain.text.slice(piece.end));
    const sign = isNaira ? 'naira' : signWords.get(text);
    const contraction = contractions.get(text);
    const owner = /^(.+)'s$/.exec(text)?.[1];
    if (sign) add(piece, [sign]);
    else if (contraction) add(piece, contraction.split(' '));
    else if (owner) add(piece, [owner.replaceAll("'", '')], true);
    else if (/^(\p{L}\.)+\p{L}?$/u.test(text)) add(piece, [text.replaceAll('.', '')]);
    else add(piece, [text.replaceAll("'", '')], endsWithOwner(plain.text, piece));
  }
  return tokens;
}

/** "2nd", "9ja" and "2a127" are one word, but "5kg" is a number and its unit. */
function joinDigitsAndLetters(text: string): Piece[] {
  const joined: Piece[] = [];
  for (const match of text.matchAll(pieces)) {
    const piece = { text: match[0], start: match.index, end: match.index + match[0].length };
    const before = joined.at(-1);
    if (
      before?.end === piece.start &&
      /^\d+$/.test(before.text) &&
      /^[\p{L}\p{N}]/u.test(piece.text) &&
      !attachedUnits.has(piece.text)
    ) {
      before.text += piece.text;
      before.end = piece.end;
    } else joined.push(piece);
  }
  return joined;
}

/** "The companies' output", but not the end of a quotation: "'oil sales'". */
function endsWithOwner(text: string, { text: word, end }: Piece): boolean {
  return (
    word.endsWith('s') &&
    /^'(?![\p{L}\p{N}])/u.test(text.slice(end, end + 2)) &&
    !/(^|[^\p{L}\p{N}])'/u.test(text.slice(0, end))
  );
}
