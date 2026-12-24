// Finds the words that ask. "What", "which" and "how much" only introduce the subject, so they are
// optional. Every other one says what is asked for, and an answer has to take it into account:
// "why did gas production fall" is no question about the figure.
import type { QuestionValue, Span, Tagger } from '../../contract.ts';
import { isActivity, namesQuantity } from '../../lexicon/roots.ts';
import { operationWords } from '../../lexicon/words.ts';
import { breaks, phraseList } from '../phrases.ts';
import { sentencesOf, type Sentence } from '../sentence.ts';
import { spanOf } from '../span.ts';
import { readUnitAt } from '../units/read.ts';

type Word = QuestionValue['word'];

const questionWords = phraseList<Word>([
  ['what', 'what'],
  ['which', 'which'],
  ['where', 'where'],
  ['when', 'when'],
  ['why', 'why'],
  ['who|whom|whose', 'who'],
  ['how', 'how'],
  // "How about crude oil?" is a request like "what about".
  ['how about', 'what'],
  ['how many', 'how-many'],
  // "May" is a slip for "many" where something that is counted follows.
  ['how may barrels|rigs|litres|days|months|tonnes|times', 'how-many'],
  ['how come', 'why'],
  ['what|which date|time', 'when'],
  ['by what date|time', 'when'],
  ['what caused|cause|causes', 'why'],
  ['what is|was the? cause|reason|reasons', 'why'],
  ['what is|are|was causing|driving|behind', 'why'],
  ['what led to', 'why'],
  ['meaning|definition of?', 'meaning'],
  ['define|defined', 'meaning'],
  ['full form|meaning of?', 'meaning'],
]);

const questions: Tagger = {
  words: ['define', 'definition', 'meaning', 'caused', 'reason'],

  tag: (question, context) =>
    sentencesOf(question, context).flatMap((sentence) => {
      const spans: Span[] = [];
      for (let at = sentence.start; at < sentence.end;) {
        const found =
          readMeaning(sentence, at) ??
          readCause(sentence, at) ??
          readHowMuch(sentence, at) ??
          readPhrase(sentence, at);
        const last = found?.tokens.at(-1);
        if (found && !spans.some(({ tokens }) => found.tokens.some((own) => tokens.includes(own))))
          spans.push(spanFrom(sentence, found));
        // The span may leave words out, which can ask for something themselves.
        at = found && last === at + found.tokens.length - 1 ? last + 1 : at + 1;
      }
      return spans;
    }),
};
export default questions;

interface Found {
  tokens: number[];
  word: Word;
}

function spanFrom(sentence: Sentence, { tokens, word }: Found): Span {
  // "Which gas" asks for a kind of gas. "Which gas figure" does not.
  const isKind =
    word === 'which' &&
    !sentence
      .indexes()
      .some((at) => at > (tokens[0] as number) && namesQuantity(sentence.word(at)));
  const isOptional = /^(what|which|how-much)$/.test(word) && !isKind;
  return spanOf(
    sentence.question,
    'question',
    tokens,
    { word },
    isOptional ? { optional: true } : {},
  );
}

const tokensFrom = (at: number, end: number) =>
  Array.from({ length: end - at }, (_, index) => at + index);

function readPhrase(sentence: Sentence, at: number): Found | undefined {
  const phrase = questionWords.find(sentence.question, at, ({ end }) => end <= sentence.end);
  if (!phrase) return undefined;
  // What is counted is no part of the question word.
  const end = sentence.word(at + 1) === 'may' ? at + 2 : phrase.end;
  return { tokens: tokensFrom(at, end), word: phrase.meaning };
}

/** "What made oil production drop", "wetin make gas fall", "what drove the rise". */
function readCause(sentence: Sentence, at: number): Found | undefined {
  const isCause =
    sentence.word(at) === 'what' &&
    /^(made|make|makes|drove|drives|pushed)$/.test(sentence.word(at + 1)) &&
    sentence.indexes().some((index) => index > at + 1 && operationWords.has(sentence.word(index)));
  return isCause ? { tokens: [at, at + 1], word: 'why' } : undefined;
}

/** What somebody pays, whatever it is for. */
const payments =
  /^(fees?|licences?|permits?|penalty|penalties|levy|levies|royalty|royalties|bonus|tax|taxes|charges?|fine|fines|deposit|capital|price|prices|cost|costs)$/;

function readHowMuch(sentence: Sentence, at: number): Found | undefined {
  const word = (index: number) => sentence.word(index);
  if (word(at) !== 'how' || word(at + 1) !== 'much') return undefined;
  const plain: Found = { tokens: [at, at + 1], word: 'how-much' };
  // "How much of the gas is flared" asks for a part.
  if (word(at + 2) === 'of') return plain;
  const all = sentence.indexes();
  const rest = all.filter((index) => index > at + 1);
  const verb = rest.find((index) => /^(is|are|was|were|be)$/.test(word(index)));
  if (verb === undefined && word(at + 2) !== 'for') return plain;
  // "How much of the figure is crude, and how much is condensate" asks for two parts.
  if (all.some((index) => index < at - 1 && word(index) === 'much' && word(index + 1) === 'of'))
    return plain;
  // "How much is petrol" asks for a price, and "how much gas is there" for what lies in the ground.
  // A word for what is measured makes it a figure: "how much gas is sold". A licence to sell gas
  // is paid for all the same.
  const isPaid = verb === at + 2 && rest.some((index) => payments.test(word(index)));
  const isMeasured = rest.some(
    (index) =>
      namesQuantity(word(index)) ||
      operationWords.has(word(index)) ||
      /^(stolen|lost|refined|spilled|spilt|burnt|burned)$/.test(word(index)) ||
      isWantedUnit(sentence, index),
  );
  const isPrice = isPaid && !/^prices?$/.test(word(verb + 1)) && !isActivity(word(verb + 1));
  if (isMeasured && !isPrice) return plain;
  return {
    tokens: [at, at + 1, ...(verb === undefined ? [] : [verb])],
    word: 'how-much-is',
  };
}

/** "In barrels a day". "A barrel of oil" is something to pay for. */
const isWantedUnit = (sentence: Sentence, at: number): boolean =>
  sentence.word(at - 1) === 'in' && readUnitAt(sentence.question, at) !== undefined;

/** "What does X mean", "what is meant by X", "X stands for what", "wetin X mean". */
function readMeaning(sentence: Sentence, at: number): Found | undefined {
  const word = (index: number) => sentence.word(index);
  if (word(at) !== 'what') return undefined;
  const rest = sentence.indexes().filter((index) => index > at);
  const last = rest.at(-1);
  // "PMS stands for what?"
  if (/^stands?$/.test(word(at - 2)) && word(at - 1) === 'for')
    return { tokens: [at - 2, at - 1, at], word: 'meaning' };
  const verb = /^(is|are|do|does|did|be)$/.test(word(at + 1)) ? [at + 1] : [];
  const means = rest.find((index) => {
    if (/^(means|meant)$/.test(word(index))) return true;
    if (/^stands?$/.test(word(index))) return word(index + 1) === 'for';
    // "What was the mean" and "what is mean production" ask for an average.
    if (word(index) !== 'mean' || /^(the|a|or)$/.test(word(index - 1))) return false;
    if (word(index - 1) === 'you') return true;
    const isVerb = /^(do|does|did)$/.test(word(at + 1)) ? index > at + 2 : verb.length === 0;
    const isClosed = index === last || breaks(sentence.gap(index + 1));
    return isVerb && (isClosed || /^(when|if|that|by|for|in|on)$/.test(word(index + 1)));
  });
  if (means === undefined) return undefined;
  const after = /^(by|for|when|if|that)$/.test(word(means + 1)) ? [means + 1] : [];
  const subject = /^(you|it)$/.test(word(means - 1)) ? [means - 1] : [];
  return { tokens: [at, ...verb, ...subject, means, ...after], word: 'meaning' };
}
