import type { Question, Span, SpanType, SpanValues, TaggedQuestion, Token } from '../contract.ts';

interface Options {
  /** 1 when left out. */
  confidence?: number;
  /** An answer may leave the span unused without saying so. */
  optional?: true;
  /** A name made of ordinary words, see Span in contract.ts. */
  transparent?: true;
}

/** Makes a span from the tokens with these indexes. */
export function spanOf<Type extends SpanType>(
  q: Question,
  type: Type,
  tokens: readonly number[],
  value: SpanValues[Type],
  { confidence = 1, optional, transparent }: Options = {},
): Span<Type> {
  const indexes = [...new Set(tokens)].sort((a, b) => a - b);
  const [first, last] = [indexes[0], indexes.at(-1)];
  if (first === undefined || last === undefined || !q.tokens[first] || !q.tokens[last])
    throw new RangeError(`A ${type} span needs tokens of the question`);
  const words = indexes.map((index) => q.tokens[index] as Token);
  const resolvedFrom = words.flatMap((word) => word.corrected ?? []);
  return {
    type,
    value,
    start: first,
    end: last + 1,
    tokens: indexes,
    surface: surfaceOf(q, words),
    confidence,
    ...(resolvedFrom.length ? { resolvedFrom } : {}),
    ...(optional ? { optional } : {}),
    ...(transparent ? { transparent } : {}),
  } as Span<Type>;
}

/** The indexes from start up to, and without, end. */
export const range = (start: number, end: number): number[] =>
  Array.from({ length: Math.max(0, end - start) }, (_, index) => start + index);

/** The words as the visitor wrote them. Words that stood side by side keep the signs between. */
export function surfaceOf(q: Question, tokens: readonly Token[]): string {
  let text = '';
  let end: number | undefined;
  let previous: Token | undefined;
  for (const token of tokens) {
    // Two tokens can come from one word: "whats".
    if (previous && token.start === previous.start) continue;
    const adjacent = previous !== undefined && token.index === previous.index + 1;
    text +=
      end === undefined
        ? q.original.slice(token.start, token.end)
        : (adjacent ? q.original.slice(end, token.start) : ' ') +
          q.original.slice(token.start, token.end);
    end = token.end;
    previous = token;
  }
  return text.replace(/\s+/g, ' ');
}

/** The spans of one type. */
export const spansOf = <Type extends SpanType>(
  { spans }: Pick<TaggedQuestion, 'spans'>,
  type: Type,
): Span<Type>[] => spans.filter((span) => span.type === type) as Span<Type>[];

/** All the tokens, or their indexes, of these spans. */
export const tokensOf = <T = number>(spans: readonly { tokens: readonly T[] }[]): T[] =>
  spans.flatMap(({ tokens }) => tokens);

export const indexesOf = (tokens: readonly { index: number }[]): number[] =>
  tokens.map(({ index }) => index);

export const unique = <Item>(items?: Iterable<Item>): Item[] => [...new Set(items)];

export const hasWord = (tokens: readonly { text: string }[], pattern: RegExp): boolean =>
  tokens.some(({ text }) => pattern.test(text));

/** The words of a question, joined by single spaces, for a pattern over several of them. */
export const wordsOf = ({ tokens }: Pick<Question, 'tokens'>): string =>
  tokens.map(({ text }) => text).join(' ');

/** The names of records of one kind. */
export const namesOfKind = (
  q: TaggedQuestion,
  kind: SpanValues['entity']['kind'],
): Span<'entity'>[] => spansOf(q, 'entity').filter(({ value }) => value.kind === kind);
