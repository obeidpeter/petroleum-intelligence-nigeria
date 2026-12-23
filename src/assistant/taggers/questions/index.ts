// Finds the words that ask. "What", "which" and "how much" only introduce the subject, so they are
// optional. Every other one says what is asked for, and an answer has to take it into account:
// "why did gas production fall" is no question about the figure.
import type { Question, QuestionValue, Span, Tagger } from '../../contract.ts';
import { namesQuantity } from '../../lexicon/roots.ts';
import { operationWords } from '../../lexicon/words.ts';
import { range, spanOf } from '../span.ts';

const single: Record<string, QuestionValue['word']> = {
  what: 'what',
  which: 'which',
  where: 'where',
  when: 'when',
  why: 'why',
  who: 'who',
  whom: 'who',
  whose: 'who',
  how: 'how',
};

const questions: Tagger = {
  words: ['define', 'definition', 'meaning'],

  tag(question) {
    const spans: Span[] = [];
    for (let at = 0; at < question.tokens.length;) {
      const span = readMeaning(question, at) ?? readHow(question, at) ?? readWord(question, at);
      if (span) spans.push(span);
      at = span && span.tokens.length === span.end - span.start ? span.end : at + 1;
    }
    return spans;
  },
};
export default questions;

const make = (question: Question, tokens: number[], word: QuestionValue['word']): Span =>
  spanOf(
    question,
    'question',
    tokens,
    { word },
    /^(what|which|how-much)$/.test(word) ? { optional: true } : {},
  );

function readWord(question: Question, at: number): Span | undefined {
  const word = single[question.tokens[at]?.text ?? ''];
  if (!word) return undefined;
  // "Which gas" asks for a kind of gas. "Which gas figure" does not.
  const isOpen =
    word === 'which' &&
    !restOfSentence(question, at).some((it) => namesQuantity(question.tokens[it]?.text ?? ''));
  return isOpen ? spanOf(question, 'question', [at], { word }) : make(question, [at], word);
}

/** The indexes of the other tokens of the sentence, from this one on. */
function restOfSentence({ tokens }: Question, at: number): number[] {
  const end = tokens.findIndex(({ index, gap }) => index > at && /[.;?!]/.test(gap));
  return range(at + 1, end < 0 ? tokens.length : end);
}

function readHow(question: Question, at: number): Span | undefined {
  const text = (index: number) => question.tokens[index]?.text ?? '';
  if (text(at) !== 'how') return undefined;
  // "How about crude oil?" is a request like "what about".
  if (text(at + 1) === 'about') return make(question, [at, at + 1], 'what');
  if (text(at + 1) === 'many') return make(question, [at, at + 1], 'how-many');
  if (text(at + 1) !== 'much') return undefined;
  // "How much is petrol" asks for a price, and "how much gas is there" for what lies in the ground.
  // A word for what is measured makes it a figure: "how much gas is sold".
  const rest = restOfSentence(question, at + 1);
  const isMeasured = rest.some(
    (index) => namesQuantity(text(index)) || operationWords.has(text(index)),
  );
  const verb = rest.find((index) => /^(is|are|was|were|be)$/.test(text(index)));
  const isAsked = verb !== undefined || text(at + 2) === 'for';
  return !isMeasured && isAsked
    ? make(question, [at, at + 1, ...(verb === undefined ? [] : [verb])], 'how-much-is')
    : make(question, [at, at + 1], 'how-much');
}

/** "What does X mean", "what is meant by X", "what does X stand for", "meaning of X". */
function readMeaning(question: Question, at: number): Span | undefined {
  const { tokens } = question;
  const text = (index: number) => tokens[index]?.text ?? '';
  if (/^(meaning|definition)$/.test(text(at)))
    return make(question, text(at + 1) === 'of' ? [at, at + 1] : [at], 'meaning');
  if (/^(define|defined)$/.test(text(at))) return make(question, [at], 'meaning');
  if (text(at) !== 'what') return undefined;
  const rest = restOfSentence(question, at);
  const verb = /^(is|are|do|does|did)$/.test(text(at + 1)) ? [at + 1] : [];
  const does = /^do/.test(text(at + 1));
  const means = rest.find((index) => {
    if (/^(means|meant)$/.test(text(index))) return true;
    // "What was mean production" asks for an average.
    if (text(index) === 'mean')
      return index === rest.at(-1) || text(index - 1) === 'you' || (does && index > at + 2);
    return /^stands?$/.test(text(index)) && text(index + 1) === 'for';
  });
  if (means === undefined) return undefined;
  const after = /^(by|for)$/.test(text(means + 1)) ? [means + 1] : [];
  const you = text(means - 1) === 'you' ? [means - 1] : [];
  return make(question, [at, ...verb, ...you, means, ...after], 'meaning');
}
