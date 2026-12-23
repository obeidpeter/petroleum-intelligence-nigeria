// Word accounting: the safety net of the assistant. After an intent has won, every word of the
// question must have been used by it, or be a word that changes nothing. What is left shows that the
// question asks for something the answer would not say.
import type { Context, Question, Score, Span, TaggedQuestion, Token } from '../contract.ts';
import {
  ignorableWords,
  linkingWords,
  openingWords,
  operationWords,
  politeWords,
  timeWords,
} from '../lexicon/words.ts';
import { surfaceOf } from '../taggers/span.ts';

/** Why a word that was not used stops the answer. */
export type Obstacle =
  /** Time that was not read, or that the answer does not take into account. */
  | 'time'
  /** A calculation or comparison that the answer does not make. */
  | 'operation'
  /** Something a tagger recognised and the intent does not use, such as a state. */
  | 'dimension'
  /** A word that nobody knows in a place where it narrows the question: "by Shell". */
  | 'unknown';

export interface LeftOver {
  tokens: readonly Token[];
  /** The words as the visitor wrote them. */
  surface: string;
  obstacle: Obstacle;
  /** The span that nobody used, for a dimension. */
  span?: Span;
}

export interface Account {
  /** With one of these, no answer may be given. */
  blocking: readonly LeftOver[];
  /** Words to mention as not used. */
  notUsed: readonly string[];
}

/** A question may break up into parts with a sense of their own at these words. */
const askingWords = new Set(['what', 'which', 'how']);
/** Before a month these open a period: "from June" is not June. */
const openPeriodWords = new Set(['from', 'by', 'to']);
const determiners = new Set('a an the this that these those any some all my our your'.split(' '));

/** Works out what a question would lose if the intent with this score answered it. */
export function account(
  question: TaggedQuestion,
  { uses, words = [], loose }: Pick<Score, 'uses' | 'words' | 'loose'>,
  { lexicon }: Context,
): Account {
  const { tokens, spans } = question;
  const used = new Set([...uses.flatMap((span) => span.tokens), ...words]);
  const sentences = sentenceOfEach(tokens);
  const activeSentences = new Set(
    uses.filter((span) => !span.optional).flatMap((span) => span.tokens.map((at) => sentences[at])),
  );
  const capitalsMatter = hasOrdinaryCapitals(tokens);

  /** Undefined when the word may be left out; null when it only has to be mentioned. */
  const judge = (token: Token): Obstacle | null | undefined => {
    const { index, text } = token;
    if (used.has(index)) return undefined;
    const own = spans.filter((span) => span.tokens.includes(index) && !span.optional);
    const active = activeSentences.has(sentences[index]) || !activeSentences.size;
    if (own.some((span) => span.type === 'period' && span.value.form === 'unread'))
      return active ? 'time' : null;
    if (own.some((span) => span.type === 'operation' && span.value.name === 'unsupported'))
      return active ? 'operation' : null;
    if (own.length) {
      if (loose) return null;
      if (own.every((span) => span.type === 'period')) return 'time';
      return own.every((span) => span.type === 'operation') ? 'operation' : 'dimension';
    }
    if (spans.some((span) => span.tokens.includes(index))) return undefined;
    if (isOpenPeriod(index)) return 'time';
    if (ignorableWords.has(text) || isHowMuch(index)) return undefined;
    if (token.candidates?.some((word) => timeWords.has(word.toLowerCase()))) return 'time';
    if (active && timeWords.has(text)) return 'time';
    if (active && operationWords.has(text)) return 'operation';
    if (opensSentence(token)) return undefined;
    return !loose && narrows(token, active) ? 'unknown' : null;
  };

  /** "How" alone asks for a method or a reason. "How much" asks for a figure. */
  const isHowMuch = (index: number) =>
    tokens[index]?.text === 'how' && /^(much|many)$/.test(tokens[index + 1]?.text ?? '');

  /** "From June" and "by June", when no tagger took the first word. */
  const isOpenPeriod = (index: number) => periodAfter(index) !== undefined;
  const periodAfter = (index: number) =>
    openPeriodWords.has(tokens[index]?.text ?? '')
      ? uses.find((span) => span.type === 'period' && span.start === index + 1)
      : undefined;

  /** "Draft a briefing on crude oil": the first word is a request. */
  const opensSentence = ({ index, text }: Token) =>
    openingWords.has(text) &&
    sentences[index] !== sentences[index - 1] &&
    /^(a|an|the|me|us|this|my)$/.test(tokens[index + 1]?.text ?? '');

  const narrows = (token: Token, active: boolean): boolean => {
    if (token.possessive || token.number !== undefined) return true;
    if (
      capitalsMatter &&
      token.capitalised &&
      sentences[token.index] === sentences[token.index - 1]
    )
      return true;
    if (followsLink(token)) return true;
    // In a sentence with something the answer uses, a word is free only before the question itself:
    // "Chairman, what was ...".
    return active && !isBeforeQuestion(token);
  };

  /** "By Shell", "in the northern part". */
  const followsLink = ({ index }: Token): boolean => {
    for (let at = index - 1; at >= 0 && sentences[at] === sentences[index]; at--) {
      if (tokens[at + 1]?.gap === ',') return false;
      const { text } = tokens[at] as Token;
      if (linkingWords.has(text)) return true;
      if (!determiners.has(text)) return false;
    }
    return false;
  };

  /**
   * "Quick one, what was ...": nothing before it is used, and the question starts after it. A name
   * there still counts: "Chevron: what was ...".
   */
  const isBeforeQuestion = ({ index, text, capitalised }: Token): boolean => {
    if (capitalsMatter && capitalised && !lexicon.isKnown(text)) return false;
    if (tokens[index + 1]?.gap === ':') return false;
    const own = tokens.filter((token) => sentences[token.index] === sentences[index]);
    return (
      !own.some((token) => token.index <= index && used.has(token.index)) &&
      own.some(
        ({ index: at, text: word, gap }) =>
          at > index && (askingWords.has(word) || politeWords.has(word) || gap === ','),
      )
    );
  };

  const judged = tokens.map((token) => ({ token, verdict: judge(token) }));
  return {
    blocking: groups(judged.filter((item) => item.verdict)).map((items) => {
      const [first] = items.map((item) => item.token) as [Token];
      const last = items.at(-1)?.token.index ?? first.index;
      const own = tokens.slice(first.index, periodAfter(last)?.end ?? last + 1);
      const span = spans.find((item) => item.tokens.includes(first.index) && !item.optional);
      return {
        tokens: own,
        surface: surfaceOf(question, own),
        obstacle: items[0]?.verdict as Obstacle,
        ...(span ? { span } : {}),
      };
    }),
    notUsed: groups(judged.filter((item) => item.verdict === null)).map((items) =>
      surfaceOf(
        question,
        items.map((item) => item.token),
      ),
    ),
  };
}

/** Puts words together that stand side by side and were judged alike. */
function groups<Item extends { token: Token; verdict: unknown }>(items: readonly Item[]): Item[][] {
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

/** The number of the sentence of each token. */
function sentenceOfEach(tokens: Question['tokens']): number[] {
  let number = 0;
  return tokens.map(({ gap }, index) => (index && /[.;?!]/.test(gap) ? ++number : number));
}

/** False for "OIL PRODUCTION" and "Oil Production In June", where capitals say nothing. */
function hasOrdinaryCapitals(tokens: Question['tokens']): boolean {
  const others = tokens.slice(1).filter((token) => ignorableWords.has(token.text));
  const letters = others.length ? others : tokens.slice(1).filter((token) => !token.number);
  const capitals = letters.filter((token) => token.capitalised).length;
  return capitals * 2 <= letters.length;
}
