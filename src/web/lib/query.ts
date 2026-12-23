// Reads the part of an address after the "?". A page lists its parameters once, with the values it
// allows. Any other value gives way to the usual one, and a notice says so. Anyone can write a link,
// so nothing here throws.
import { formatPeriod, isPeriod } from '../../shared/periods.ts';
import type { Query } from '../../shared/links.ts';
import { firstCharacters } from './text.ts';

export interface Parameter<Value> {
  /** What the page shows when the address does not say. */
  usual: Value;
  /** The value that these words ask for, and a sentence when it is not quite what they ask for. */
  read(words: readonly string[]): { value: Value; notice?: string };
  /** The words for an address. */
  write(value: Value): string | readonly string[];
}

/** Any kind of parameter, by its name in the address. */
export type Parameters = Readonly<
  Record<
    string,
    {
      usual: unknown;
      read(words: readonly string[]): { value: unknown; notice?: string };
      write(value: never): string | readonly string[];
    }
  >
>;
export type Values<List extends Parameters> = {
  [Name in keyof List]: List[Name]['usual'];
};

/** A sentence for the reader: what the link asked for, what is shown instead, and why. */
export interface QueryNotice {
  /** The name of the parameter. The notice goes when the reader changes it. */
  name: string;
  text: string;
}

export interface ReadQuery<List extends Parameters> {
  values: Values<List>;
  /** For AddressNotice. */
  notices: QueryNotice[];
}

/** Reads the parameters of a page. Others are ignored, because links often carry some. */
export function readQuery<List extends Parameters>(
  query: URLSearchParams,
  parameters: List,
): ReadQuery<List> {
  const notices: QueryNotice[] = [];
  const values = Object.entries(parameters).map(([name, parameter]) => {
    const words = query
      .getAll(name)
      // Without the invisible signs that could change how the notice around the word reads.
      .map((word) =>
        word
          .replace(/\p{Cf}/gu, '')
          .replace(/[\p{Cc}\s]+/gu, ' ')
          .trim(),
      )
      .filter((word) => word);
    // An empty field of a form is the same as none.
    if (!words.length) return [name, parameter.usual];
    const { value, notice } = parameter.read(words);
    if (notice) notices.push({ name, text: notice });
    return [name, value];
  });
  return { values: Object.fromEntries(values) as Values<List>, notices };
}

/** The query for a link to the same page with these values. What is usual is left out. */
export function writeQuery<List extends Parameters>(
  values: Partial<Values<List>>,
  parameters: List,
): Query {
  return Object.fromEntries(
    Object.entries(parameters).flatMap(([name, parameter]) => {
      if (!(name in values)) return [];
      const { usual, write } = parameter as unknown as Parameter<unknown>;
      const text = write(values[name]);
      return String(text) === String(write(usual)) ? [] : [[name, text]];
    }),
  );
}

// ---------- Kinds of parameters ----------

/** The value for `text`, and a notice when the link asks for more than one. */
export const onlyOne = <Value>(
  asked: readonly string[],
  what: string,
  value: Value,
  text: string,
): { value: Value; notice?: string } => ({
  value,
  ...(new Set(asked).size > 1
    ? {
        notice: `The link gives more than one ${what}. The page uses the first, ${quote(text)}.`,
      }
    : {}),
});

/** Words that the reader typed. `longest` belongs into the field as well. */
export function words({ longest = 80 } = {}): Parameter<string> & { longest: number } {
  return {
    usual: '',
    longest,
    read(asked) {
      const [word = ''] = asked;
      const value = firstCharacters(word, longest);
      if (value === word) return onlyOne(asked, 'text to look for', value, value);
      return {
        value: value.trim(),
        notice: `The words in the link are too long. The page uses the first ${longest} characters.`,
      };
    },
    write: (value) => value,
  };
}

interface Choices<Id extends string> {
  /** What is chosen, in the singular: "category". */
  what: string;
  /** The label of each value, as the page shows it. */
  options: Readonly<Record<Id, string>>;
}

/** One of several values. The one for "all" is usually the empty text. */
export function oneOf<Id extends string>({
  what,
  options,
  usual,
}: Choices<Id> & { usual: NoInfer<Id> }): Parameter<Id> {
  const known = (word: string): word is Id => Object.hasOwn(options, word);
  return {
    usual,
    read(asked) {
      const [word = ''] = asked;
      if (!known(word))
        return {
          value: usual,
          notice: `The link asks for the ${what} ${quote(word)}, which this page does not have. It shows “${options[usual]}” instead.`,
        };
      if (asked.length === 1) return { value: word };
      return {
        value: word,
        notice: `The link asks for more than one ${what}. The page shows the first, “${options[word]}”.`,
      };
    },
    write: (value) => value,
  };
}

/** Several values, separated by commas or given one by one, as the boxes of a form do. */
export function manyOf<Id extends string>({
  what,
  plural = `${what}s`,
  options,
  usual,
  most = Infinity,
}: Choices<Id> & {
  plural?: string;
  usual: readonly NoInfer<Id>[];
  /** How many can be shown together. */
  most?: number;
}): Parameter<readonly Id[]> {
  const known = (word: string): word is Id => Object.hasOwn(options, word);
  const list = (ids: readonly Id[]) => ids.map((id) => `“${options[id]}”`).join(', ');
  return {
    usual,
    read(asked) {
      const wanted = [...new Set(asked.flatMap((text) => text.split(',')))]
        .map((word) => word.trim())
        .filter((word) => word);
      const found = wanted.filter(known);
      const unknown = wanted.filter((word) => !known(word));
      const value = found.length ? found.slice(0, most) : usual;
      const problems = [
        ...(unknown.length
          ? [
              `The link asks for the ${unknown.length > 1 ? plural : what} ${unknown.slice(0, 3).map(quote).join(', ')}${unknown.length > 3 ? ' and others' : ''}, which this page does not have.`,
            ]
          : []),
        ...(found.length > most
          ? [`The link asks for ${found.length} ${plural}. The page shows ${most} at most.`]
          : []),
      ];
      if (!problems.length) return { value };
      const shown = value.length ? ` It shows ${list(value)}.` : '';
      return { value, notice: problems.join(' ') + shown };
    },
    write: (value) => value,
  };
}

/** A month within the ones that have figures. */
export function month({
  what,
  first,
  last,
  usual,
}: {
  /** "first month", for example. */
  what: string;
  first: string;
  last: string;
  usual: string;
}): Parameter<string> {
  return {
    usual,
    read(asked) {
      const [word = ''] = asked;
      if (isPeriod(word) && word >= first && word <= last)
        return onlyOne(asked, what, word, formatPeriod(word));
      const value = !isPeriod(word) ? usual : word < first ? first : last;
      const month = isPeriod(word) ? formatPeriod(word) : quote(word);
      const why = isPeriod(word)
        ? `The figures run from ${formatPeriod(first)} to ${formatPeriod(last)}.`
        : 'That is not a month.';
      return {
        value,
        notice: `The link asks for ${month} as the ${what}. ${why} The page uses ${formatPeriod(value)}.`,
      };
    },
    write: (value) => value,
  };
}

/** A whole number, such as a quantity in a calculator. */
export function wholeNumber({
  what,
  least,
  most,
  usual,
}: {
  what: string;
  least: number;
  most: number;
  usual: number;
}): Parameter<number> {
  return {
    usual,
    read(asked) {
      const [word = ''] = asked;
      const number = /^\d{1,15}$/.test(word) ? Number(word) : NaN;
      if (number >= least && number <= most) return onlyOne(asked, what, number, String(number));
      return {
        value: usual,
        notice: `The link gives ${quote(word)} as the ${what}. It has to be a whole number from ${least} to ${most}. The page uses ${usual}.`,
      };
    },
    write: String,
  };
}

/** Words from an address, shortened, in quotation marks. */
export function quote(text: string): string {
  const start = firstCharacters(text, 30);
  return `“${start}${start === text ? '' : '…'}”`;
}
