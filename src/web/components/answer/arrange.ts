// Where the parts of an answer stand. It looks at their kind, their length and what the title says
// already, and never at what they mean.
import { firstSentence } from '../../lib/text.ts';
import type { ReadAnswer, ReadBlock } from './read.ts';
import { writeValue } from './values.ts';

export interface Arranged {
  /**
   * The only figure, when the title gives it. Its status and unit then stand right below the title,
   * and it is not said again.
   */
  figure?: Extract<ReadBlock, { type: 'stat' }>;
  /** The text that the answer begins with: a definition, a date, or why there is no figure. */
  lead?: {
    /** Empty when it would repeat the title. */
    label: string;
    /** The first sentence that the title does not say. */
    first: string;
    rest: string;
    more: readonly string[];
    /** True when the title only names the thing, so that the first sentence is the answer. */
    isAnswer: boolean;
  };
  /** What belongs to the answer and is short: it stands before the links and the sources. */
  near: ReadBlock[];
  /** Explanations, and whatever is long. */
  far: ReadBlock[];
}

/** A longer sentence is read and not seen at a glance. */
export const longestTitle = 100;

/** So many lines of a phone may stand between an answer and what a reader does with it. */
const room = 18;

export function arrange({ kind, title, query, blocks, links }: ReadAnswer): Arranged {
  const [start] = blocks;
  const text = start?.type === 'text' ? start : undefined;
  const figures = blocks.filter((block) => block.type === 'stat');
  const [only] = figures;
  // The title of an answer about two measures gives a figure of only one of them a status.
  const isOne = figures.length === 1 && (query?.measures.length ?? 0) <= 1;
  const figure = isOne && only && isInTitle(title, only) ? only : undefined;

  const sentences = text ? sentencesOf(text.text).filter((one) => !isSaid(title, one)) : [];
  const [first = '', ...rest] = sentences;
  // "Bunkering" is the name of the page that the answer leads to. "DPR no longer exists" says it all.
  const names =
    /^(glossary|content)$/.test(query?.intent ?? '') &&
    links.some(({ label }) => label.toLowerCase().includes(title.toLowerCase()));
  const others = blocks.filter(
    (block) =>
      block !== text &&
      block !== figure &&
      !(block.type === 'calc' && !block.more && isSaid(title, block.text)),
  );
  let lines = 0;
  const end = others.findIndex((block) => (lines += linesOf(block)) > room);
  // A table at the start is the answer, however long. Its first rows stand there.
  const count = end < 0 ? others.length : others[0]?.type === 'table' ? Math.max(1, end) : end;
  return {
    ...(figure ? { figure } : {}),
    ...(text && (first || text.more)
      ? {
          lead: {
            label: isSame(text.label, title) ? '' : text.label,
            first,
            rest: rest.join(' '),
            more: text.more ?? [],
            isAnswer: names && kind === 'answer' && first.length <= longestTitle,
          },
        }
      : {}),
    near: others.slice(0, count),
    far: others.slice(count),
  };
}

// ---------- What the title says already ----------

/** True when the title of the answer already gives the figure of a block. */
export function isInTitle(title: string, block: ReadBlock): boolean {
  if (block.type !== 'stat') return false;
  const written = writeValue(block.value, block.unit, block.digits);
  const at = title.indexOf(written);
  // "31 rigs" also stands in "131 rigs".
  return (
    at >= 0 &&
    !/[\d.,]$/.test(title.slice(0, at)) &&
    !/^[\d]/.test(title.slice(at + written.length))
  );
}

const wordsOf = (text: string): string[] =>
  text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:[.,:/’'-][\p{L}\p{M}\p{N}]+)*%?/gu) ?? [];

const isSame = (one: string, other: string) => wordsOf(one).join(' ') === wordsOf(other).join(' ');

/** Words that hold a sentence together and say nothing alone. */
const small = new Set(['a', 'an', 'and', 'by', 'in', 'is', 'of', 'than', 'the', 'this', 'to']);

/** True when a sentence has no word and no number that the title does not have. */
export function isSaid(title: string, sentence: string): boolean {
  const known = new Set(wordsOf(title));
  const words = wordsOf(sentence).filter((word) => !small.has(word));
  return words.length > 0 && words.every((word) => known.has(word));
}

function sentencesOf(text: string): string[] {
  const sentences: string[] = [];
  for (let rest = text.trim(); rest;) {
    const sentence = firstSentence(rest);
    sentences.push(sentence);
    rest = rest.slice(sentence.length).trim();
  }
  return sentences;
}

// ---------- How long a part is ----------

/** About as many characters stand on one line of a phone. */
const lineLength = 45;
const linesIn = (text: string) => Math.ceil(text.length / lineLength) || 1;

/** So many items of a list, and rows of a table, stand there at once. */
const most = { items: 8, lines: 12, rows: 16 };
const least = 3;

/** How many items of a list to show. The others are one press away. */
export function countItems(texts: readonly string[]): number {
  let lines = 0;
  const end = texts.findIndex((text) => (lines += linesIn(text)) > most.lines);
  const count = Math.min(most.items, Math.max(least, end < 0 ? texts.length : end));
  // One item more takes no more room than the line that offers it.
  return texts.length > count + 1 ? count : texts.length;
}

/** Near the answer a table is short, so that the links and the sources are not far below it. */
export function countRows(count: number, columns: number, isNear: boolean): number {
  const all = isNear ? Math.max(least, Math.floor(room / columns)) : most.rows;
  return count > all + 2 ? all : count;
}

function linesOf(block: ReadBlock): number {
  switch (block.type) {
    case 'stat':
      return 2;
    case 'calc':
      return 1 + linesIn(block.text);
    case 'list': {
      const texts = block.items.map(({ text }) => text);
      return texts.slice(0, countItems(texts)).reduce((sum, text) => sum + linesIn(text), 1);
    }
    case 'table':
      // On a phone each value of a row has its own line.
      return 1 + block.rows.length * block.columns.length;
    default:
      return Infinity;
  }
}
