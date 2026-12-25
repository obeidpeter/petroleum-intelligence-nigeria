// Reads an answer of the assistant before a page shows it. The page can be older than the assistant,
// or newer, so it may meet a kind, a block or a field that it does not know. Such a part is shown
// as plain text. Nothing that says something is dropped.
import type {
  AskResponse,
  Block,
  Citation,
  Column,
  Coverage,
  Kind,
  Link,
  Option,
} from '../../../assistant/contract.ts';
import { askedInText } from '../../../shared/asking.ts';
import { isPeriod, formatPeriod } from '../../../shared/periods.ts';
import { upperFirst } from '../../../shared/words.ts';

/** An answer that the page can show. It is plain JSON, so an island can be given one. */
export interface ReadAnswer {
  kind: Kind;
  title: string;
  interpretation: string;
  /** Left out when the answer has none that can be read. */
  query?: Pick<AskResponse['query'], 'intent' | 'operation' | 'measures' | 'periods'>;
  blocks: ReadBlock[];
  coverage?: Coverage;
  citations: Citation[];
  links: Link[];
  options: Option[];
}

/** A block, with the texts of fields that the page does not know. */
export type ReadBlock = Block & { more?: string[] };

type Fields = Readonly<Record<string, unknown>>;

/** Undefined when there is nothing in it that a reader could read. */
export function readAnswer(json: unknown): ReadAnswer | undefined {
  if (!isFields(json)) return undefined;
  const blocks = [
    ...listOf(json['blocks']).flatMap(readBlock),
    ...unknownFields(json).flatMap(([name, value]) =>
      textBlock(nameInWords(name), wordsIn(value).filter(isSaid)),
    ),
  ];
  const [first] = blocks;
  const interpretation = textOf(json['interpretation']);
  const title = textOf(json['title']) || interpretation || first?.label || '';
  if (!title) return undefined;

  const coverage = readCoverage(json['coverage']);
  const query = readQuery(json['query']);
  return {
    kind: kinds.find((kind) => kind === json['kind']) ?? 'answer',
    title,
    interpretation,
    ...(query ? { query } : {}),
    blocks,
    ...(coverage ? { coverage } : {}),
    citations: listOf(json['citations']).flatMap(readCitation),
    links: listOf(json['links']).flatMap(readLink),
    options: listOf(json['options']).flatMap(readOption),
  };
}

const kinds: readonly Kind[] = ['answer', 'clarify', 'not_covered', 'help', 'denied'];
const known = 'kind title interpretation query blocks coverage citations links options'.split(' ');

const unknownFields = (json: Fields) =>
  Object.entries(json).filter(([name]) => !known.includes(name));

/** "followUps" and "follow_ups" as the name of a part: "Follow ups". */
const nameInWords = (name: string): string =>
  upperFirst(
    name
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .toLowerCase(),
  );

/** Of a field that nobody described: a sentence or a name, and no code such as "v2" or "high". */
const isSaid = (text: string): boolean => /\s|^\p{Lu}/u.test(text);

const inText = new RegExp(`(?:[“"]|: )(${askedInText.source})`, 'gu');

/**
 * The questions that a text tells the reader to ask instead: one in quotation marks, or one after a
 * colon. A page offers them as buttons.
 */
export const questionsIn = (text: string): string[] =>
  [...text.matchAll(inText)].map(([, question = '']) => question);

// ---------- The parts ----------

function readBlock(json: unknown): ReadBlock[] {
  if (!isFields(json)) return textBlock('', wordsIn(json));
  const label = textOf(json['label']);
  const block = readKnown(json, label);
  if (!block) return textBlock(label, wordsIn({ ...json, label: undefined }));
  const names = Object.keys(block);
  const more = Object.entries(json)
    .filter(([name]) => !names.includes(name) && !(name in optional))
    .flatMap(([, value]) => wordsIn(value));
  return [more.length ? { ...block, more } : block];
}

/** Fields that a known block can have with a value that it cannot show, such as no digits. */
const optional = { value: 0, unit: 0, digits: 0, period: 0, status: 0 };

/** The block as the contract describes it, or nothing when it has another form. */
function readKnown(json: Fields, label: string): Block | undefined {
  const { type, text, value, unit, items, columns, rows } = json;
  const digits = readDigits(json['digits']);
  switch (type) {
    case 'stat': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
      const [period, status] = [textOf(json['period']), textOf(json['status'])];
      return {
        type,
        label,
        value,
        unit: textOf(unit),
        ...digits,
        ...(period ? { period } : {}),
        ...(status ? { status } : {}),
      };
    }
    case 'text':
      return textOf(text) ? { type, label, text: textOf(text) } : undefined;
    case 'calc':
      if (!textOf(text)) return undefined;
      return {
        type,
        label,
        text: textOf(text),
        ...(typeof value === 'number' && Number.isFinite(value)
          ? { value, unit: textOf(unit), ...digits }
          : {}),
      };
    case 'list':
      return Array.isArray(items) ? { type, label, items: items.flatMap(readItem) } : undefined;
    case 'table': {
      const heads = listOf(columns).flatMap(readColumn);
      const lines = listOf(rows).filter((row): row is unknown[] => Array.isArray(row));
      if (!heads.length || !lines.length) return undefined;
      // A row with more cells than there are columns would lose the last ones.
      if (lines.some((row) => row.length > heads.length)) return undefined;
      return {
        type,
        label,
        columns: heads,
        rows: lines.map((row) => heads.map((_, index) => readCell(row[index]))),
      };
    }
    default:
      return undefined;
  }
}

const readDigits = (digits: unknown): { digits?: number } =>
  Number.isInteger(digits) && Number(digits) >= 0 && Number(digits) <= 12
    ? { digits: Number(digits) }
    : {};

function readItem(json: unknown): { text: string; href?: string }[] {
  if (!isFields(json)) return wordsIn(json).map((text) => ({ text }));
  const { text, href, ...more } = json;
  const all = joined(textOf(text), wordsIn(more));
  if (!all) return [];
  return [{ text: all, ...(textOf(href) ? { href: textOf(href) } : {}) }];
}

function readColumn(json: unknown): Column[] {
  if (!isFields(json)) return [{ label: textOf(json) }];
  const { label, kind, unit } = json;
  return [
    {
      label: textOf(label),
      ...(kind === 'number' || kind === 'month' ? { kind } : {}),
      ...(textOf(unit) ? { unit: textOf(unit) } : {}),
      ...readDigits(json['digits']),
    },
  ];
}

function readCell(json: unknown): string | number | null {
  if (typeof json === 'number' && Number.isFinite(json)) return json;
  if (typeof json === 'string') return json.trim() || null;
  return wordsIn(json).join(', ') || null;
}

function readCoverage(json: unknown): Coverage | undefined {
  if (!isFields(json)) return undefined;
  const { text, used, expected, missing, ...more } = json;
  const all = joined(textOf(text), wordsIn(more));
  if (!all) return undefined;
  const count = (value: unknown) => (typeof value === 'number' ? value : 0);
  return {
    text: all,
    used: count(used),
    expected: count(expected),
    missing: listOf(missing).filter((it): it is string => typeof it === 'string' && isPeriod(it)),
  };
}

function readCitation(json: unknown): Citation[] {
  if (!isFields(json)) return [];
  const { id, title, url, period, checkedOn, locators, ...more } = json;
  const name = joined(textOf(title), wordsIn(more)) || textOf(url);
  if (!name) return [];
  const day = textOf(checkedOn);
  const places = listOf(locators).map(textOf).filter(Boolean);
  return [
    {
      id: textOf(id),
      title: name,
      url: textOf(url),
      period: textOf(period),
      checkedOn: /^\d{4}-(0\d|1[0-2])-([0-2]\d|3[01])$/.test(day) ? day : '',
      ...(places.length ? { locators: places } : {}),
    },
  ];
}

function readLink(json: unknown): Link[] {
  if (!isFields(json)) return [];
  const { label, href, ...more } = json;
  const text = joined(textOf(label), wordsIn(more)) || textOf(href);
  return text ? [{ label: text, href: textOf(href) }] : [];
}

function readOption(json: unknown): Option[] {
  if (!isFields(json)) return wordsIn(json).map((text) => ({ label: text, question: text }));
  const { label, question, ...more } = json;
  const text = joined(textOf(label), wordsIn(more)) || textOf(question);
  return text ? [{ label: text, question: textOf(question) || text }] : [];
}

function readQuery(json: unknown): ReadAnswer['query'] {
  if (!isFields(json)) return undefined;
  const { intent, operation, measures, periods } = json as Partial<AskResponse['query']>;
  const isTexts = (list: unknown): list is string[] =>
    Array.isArray(list) && list.every((item) => typeof item === 'string');
  return intent && operation && isTexts(measures) && isTexts(periods)
    ? { intent, operation, measures, periods: periods.filter(isPeriod) }
    : undefined;
}

// ---------- Texts in anything ----------

const isFields = (json: unknown): json is Fields =>
  typeof json === 'object' && json !== null && !Array.isArray(json);

const listOf = (json: unknown): readonly unknown[] => (Array.isArray(json) ? json : []);

const textOf = (json: unknown): string => (typeof json === 'string' ? json.trim() : '');

const joined = (text: string, more: readonly string[]): string =>
  [text, ...more].filter(Boolean).join('. ');

function textBlock(label: string, words: readonly string[]): ReadBlock[] {
  const [only = '', ...others] = words;
  if (!only) return label ? [{ type: 'text', label: '', text: label }] : [];
  if (!others.length) return [{ type: 'text', label, text: only }];
  return [{ type: 'list', label, items: words.map((text) => ({ text })) }];
}

/** Names of fields that say how to draw something, or name it for a program. */
const forPrograms = /^(type|kind|id|key|url|href|src|icon|style|class|colou?r|digits)$/i;
/**
 * An id, an address or a version, such as "asset/bonga", "https://…" and "v2.1". Words that only
 * look a little like one are shown: "non-associated", "kb/d", "12.5".
 */
const isCode = (text: string): boolean =>
  /^(https?:|\/|#)/.test(text) ||
  /^[a-z]{4,}\/[a-z]{4,}(-[a-z0-9]+)*$/.test(text) ||
  (/^[a-z][a-z0-9]*([-_/.:][A-Za-z0-9]+)+$/.test(text) && /[\d_:]/.test(text));

/** Everything that a value says, one text for each line. What stands side by side stays together. */
function wordsIn(json: unknown): string[] {
  const single = wordOf(json);
  if (single !== undefined) return single ? [single] : [];
  if (Array.isArray(json)) {
    const words = json.map(wordOf);
    // Cells, and not sentences.
    if (words.every((word) => word !== undefined && word.length < 40))
      return words.some(Boolean) ? [words.filter(Boolean).join(', ')] : [];
    return json.flatMap(wordsIn);
  }
  if (!isFields(json)) return [];
  const values = Object.entries(json).flatMap(([name, value]) =>
    forPrograms.test(name) ? [] : [value],
  );
  const side = values.map(wordOf).filter(Boolean).join(', ');
  const below = values.filter((value) => wordOf(value) === undefined).flatMap(wordsIn);
  return [...(side ? [side] : []), ...below];
}

/** A single value in words, empty when it says nothing. Undefined for a list or a group of them. */
function wordOf(json: unknown): string | undefined {
  if (typeof json === 'object' && json !== null) return undefined;
  if (typeof json === 'number') return Number.isFinite(json) ? `${json}` : '';
  const text = textOf(json);
  if (isPeriod(text)) return formatPeriod(text);
  return isCode(text) ? '' : text;
}
