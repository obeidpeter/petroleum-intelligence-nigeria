// Word accounting: the safety net of the assistant. After an intent has won, every word of the
// question must have been used by it, or belong to a phrase that changes nothing. What is left
// shows that the question asks for something the answer would not say.
//
// The rule is the same for every word of every sentence. There is no place in a question where an
// unknown word is harmless: "Offshore. Crude oil in June" asks for offshore.
import type { Score, Span, SpanType, TaggedQuestion, Token } from '../contract.ts';
import { otherNames } from '../lexicon/common-words.ts';
import {
  linkingWords,
  looseOperationWords,
  looseTimeWords,
  operationWords,
  politeWords,
  timeWords,
} from '../lexicon/words.ts';
import { hasOrdinaryCapitals, isInCapitals } from '../normalise/capitals.ts';
import { surfaceOf } from '../taggers/span.ts';
import { findFiller } from './filler.ts';

/** Why a word that was not used stops the answer. */
export type Obstacle =
  /** Time that was not read, or that the answer does not take into account. */
  | 'time'
  /** A calculation or comparison that the answer does not make. */
  | 'operation'
  /** "Why", "where", or "how much is", which asks for a price. */
  | 'question'
  /** Something a tagger recognised and the intent does not use, such as a state. */
  | 'dimension'
  /** A word that nobody knows. */
  | 'unknown';

export interface LeftOver {
  tokens: readonly Token[];
  /** The words as the visitor wrote them. */
  surface: string;
  obstacle: Obstacle;
  /** The span that nobody used, when there is one. */
  span?: Span;
}

export interface Account {
  /** With one of these, no answer may be given. */
  blocking: readonly LeftOver[];
  /** Words to mention as not used. */
  notUsed: readonly string[];
}

/** Undefined when the word may be left out. Null when it only has to be mentioned. */
type Verdict = Obstacle | null | undefined;

/** Before a month these open a period: "from June" is not June. */
const openPeriodWords = new Set(['from', 'by', 'to']);
const otherNameWords = new Set(otherNames);
/** "Nigeria's oil", but "Total's oil" is not a total. */
const mayOwn: readonly SpanType[] = ['period', 'place', 'entity', 'measure', 'topic'];

/** Works out what a question would lose if the intent with this score answered it. */
export function account(
  question: TaggedQuestion,
  { uses, words = [], loose }: Pick<Score, 'uses' | 'words' | 'loose'>,
): Account {
  const { tokens, spans } = question;
  const spansAt = byToken(spans);
  const usesAt = byToken(uses);
  const used = new Set([...uses.flatMap((span) => span.tokens), ...words]);
  /** What taggers found and the answer does not say. */
  const ignored = (index: number) =>
    spansAt(index).filter((span) => !span.optional && !span.transparent);
  const isOptional = (index: number) => spansAt(index).some((span) => span.optional);
  /** "How much" says nothing new about a figure. A reply without one leaves it unanswered. */
  const asksForAmount = (index: number) =>
    spansAt(index).some((span) => span.type === 'question' && span.value.word === 'how-much');

  const capitalsMatter = hasOrdinaryCapitals(tokens);
  /** "US" is not "us", and "IT" is not "it". */
  const isAcronym = ({ surface }: Token) => capitalsMatter && isInCapitals(surface);
  const filler = findFiller({
    tokens,
    isOptional,
    isUsed: (index) => used.has(index),
    isCalculated: ['measure', 'operation'].every((type) => uses.some((span) => span.type === type)),
    mayBeFiller: (token) =>
      (politeWords.has(token.text) || !isAcronym(token) || token.text === 'nigeria') &&
      (!token.possessive || /^(nigeria|country|nation)$/.test(token.text)),
    isPlain: (token) =>
      token.number === undefined &&
      !ignored(token.index).length &&
      !token.candidates &&
      !timeWords.has(token.text) &&
      !operationWords.has(token.text) &&
      !otherNameWords.has(token.text),
  });
  /** "From June" and "by June", when no tagger took the first word. */
  const periodAfter = (index: number) =>
    openPeriodWords.has(tokens[index]?.text ?? '')
      ? uses.find((span) => span.type === 'period' && span.start === index + 1)
      : undefined;

  const judge = (token: Token): Verdict => {
    const { index, text } = token;
    if (used.has(index)) {
      const own = usesAt(index);
      const isOwner = !own.length || own.some((span) => mayOwn.includes(span.type));
      return token.possessive && !isOwner ? 'unknown' : undefined;
    }
    const own = ignored(index);
    if (own.length) return obstacleOf(own, loose);
    if (periodAfter(index)) return 'time';
    if (loose && asksForAmount(index)) return 'question';
    if (filler.has(index)) return filler.get(index) ? null : undefined;
    if (isOptional(index)) return undefined;
    if (token.candidates?.some((word) => timeWords.has(word.toLowerCase()))) return 'time';
    if (timeWords.has(text)) return loose && looseTimeWords.has(text) ? null : 'time';
    if (operationWords.has(text))
      return loose && looseOperationWords.has(text) ? null : 'operation';
    if (loose) return null;
    return spansAt(index).some((span) => span.transparent) ? 'dimension' : 'unknown';
  };

  const judged = tokens.map((token) => ({ token, verdict: judge(token) }));
  // "By Shell" is one thing: the preposition goes with the word after it.
  for (let index = judged.length - 2; index >= 0; index--) {
    const [item, next] = judged.slice(index) as [(typeof judged)[0], (typeof judged)[0]];
    if (item.verdict === 'unknown' && next.verdict && linkingWords.has(item.token.text))
      item.verdict = next.verdict;
  }
  return {
    blocking: inGroups(judged.filter((item) => item.verdict)).map((items) => {
      const [first] = items.map((item) => item.token) as [Token];
      const last = items.at(-1)?.token.index ?? first.index;
      const own = tokens.slice(first.index, periodAfter(last)?.end ?? last + 1);
      const span = own.flatMap(({ index }) => spansAt(index)).find((item) => !item.optional);
      return {
        tokens: own,
        surface: surfaceOf(question, own),
        obstacle: items[0]?.verdict as Obstacle,
        ...(span ? { span } : {}),
      };
    }),
    notUsed: inGroups(judged.filter((item) => item.verdict === null)).map((items) =>
      surfaceOf(
        question,
        items.map((item) => item.token),
      ),
    ),
  };
}

/** The spans that cover a token. */
function byToken(spans: readonly Span[]): (index: number) => readonly Span[] {
  const found = new Map<number, Span[]>();
  for (const span of spans)
    for (const index of span.tokens) {
      const own = found.get(index);
      if (own) own.push(span);
      else found.set(index, [span]);
    }
  return (index) => found.get(index) ?? [];
}

const isPlainList = ({ value }: Span<'operation'>) => value.name === 'list' && !value.by;

/** What stands in the way when nobody used these spans, which cover the same word. */
function obstacleOf(own: readonly Span[], loose: true | undefined): Verdict {
  if (own.some((span) => span.type === 'period' && span.value.form === 'unread')) return 'time';
  if (own.some((span) => span.type === 'operation' && span.value.name === 'unsupported'))
    return 'operation';
  if (own.some((span) => span.type === 'question')) return 'question';
  // A loose reply may leave out a name, but no time and no calculation, whatever else the word is.
  const isOnly = (type: SpanType) =>
    loose ? own.some((span) => span.type === type) : own.every((span) => span.type === type);
  if (isOnly('period')) return 'time';
  // "List the refineries" is answered without a list of its own. "By month" is not.
  if (loose && own.every((span) => span.type === 'operation' && isPlainList(span))) return null;
  if (isOnly('operation')) return 'operation';
  return loose ? null : 'dimension';
}

/** Puts words together that stand side by side and were judged alike. */
function inGroups<Item extends { token: Token; verdict: unknown }>(
  items: readonly Item[],
): Item[][] {
  const result: Item[][] = [];
  for (const item of items) {
    const group = result.at(-1);
    const last = group?.at(-1);
    if (group && last?.token.index === item.token.index - 1 && last.verdict === item.verdict)
      group.push(item);
    else result.push([item]);
  }
  return result;
}
