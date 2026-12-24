// What a question leaves out: "not in June or July", "everything but gas". The span names the words
// that are left out. An answer that does not use the span is stopped, so nothing that was ruled out
// can come back as the answer.
import type { PolarityValue, Question, Tagger } from '../../contract.ts';
import { figureWords } from '../../lexicon/words.ts';
import { phraseList } from '../phrases.ts';
import { sentencesOf, type Sentence } from '../sentence.ts';
import { range, spanOf } from '../span.ts';

type Kind =
  /** Leaves out what follows. */
  | 'without'
  /** The same, where something that has a figure or a date follows. */
  | 'before-item'
  /** "Not only in June but also in July" leaves nothing out. */
  | 'nothing';

const denialWords = phraseList<Kind>([
  ['not|excluding|exclude|excludes|excl|except|excepting|without|minus|barring|besides', 'without'],
  ['except|save for', 'without'],
  ['with the exception of', 'without'],
  ['w o', 'before-item'],
  ['all|any|every|everything|everyone|anything|nothing|none but', 'without'],
  ['other|rather than', 'without'],
  ['apart|aside from', 'without'],
  ['instead of', 'without'],
  ['not counting|including|considering|include|count|use|show|add', 'without'],
  ['leave|leaves|leaving out', 'without'],
  ['no be|join|include|count', 'without'],
  ['neither|nor', 'without'],
  ['no|never|less|net|ignore|ignoring|omit|omitting|skip|skipping', 'before-item'],
  ['net of', 'before-item'],
  ['not only|just', 'nothing'],
]);

const polarity: Tagger = {
  words: denialWords.words.filter((word) => word.length > 3),
  tag: (question, context) =>
    sentencesOf(question, context).flatMap((sentence) =>
      sentence.indexes().flatMap((at) => {
        const found = read(question, sentence, at);
        return found
          ? spanOf(
              question,
              'polarity',
              found.own,
              found.value,
              found.isEmpty ? { optional: true } : {},
            )
          : [];
      }),
    ),
};
export default polarity;

interface Negation {
  own: number[];
  value: PolarityValue;
  /** The question is the same without the words. */
  isEmpty?: true;
}

function read(question: Question, sentence: Sentence, at: number): Negation | undefined {
  const { start } = sentence;
  const word = (index: number) => sentence.word(index);
  if (word(at) === 'not') {
    const before = word(at - 1);
    // "Didn't production fall?" asks whether it fell. "Don't include June" leaves June out.
    const isAsked =
      at === start + 1 &&
      (/^(does|did|is|are|was|were|has|have|had|could|would|should)$/.test(before) ||
        (before === 'do' && /^(we|you|they|i)$/.test(word(at + 1))));
    if (isAsked || (before === 'or' && at + 1 === sentence.end))
      return { own: before === 'or' ? [at - 1, at] : [at], value: { negates: [] }, isEmpty: true };
    // "I don't know the figure for June" is a request for it.
    if (
      /^(i|we)$/.test(word(at - 2)) &&
      /^(know|find|see|get|remember|understand)$/.test(word(at + 1))
    )
      return { own: range(at - 2, at + 2), value: { negates: [] }, isEmpty: true };
    // "Why doesn't the October news match", "prices are not shown": something did not happen, and
    // no month is ruled out. The next word stands for it.
    if (/^(do|does|did|is|are|was|were|has|have|had|can|could|will|would)$/.test(before)) {
      let next = at + 1;
      while (small.test(word(next))) next++;
      if (kindOf(sentence, next) === 'other' && next < sentence.end && before !== 'do')
        return { own: [at], value: { negates: [next] } };
    }
    // "Not less than" is a limit, which the operations tagger reads.
    if (/^(less|more|lower|higher|fewer|greater|below|above|under|over)$/.test(word(at + 1)))
      return undefined;
  }
  // "Every month but June" is a list, without June. "No figure for June" says what is missing.
  if (word(at) === 'but' && /^(all|any|each|every)$/.test(word(at - 2)) && sentence.isTime(at - 1))
    return { own: [at], value: { negates: reach(sentence, at + 1) } };
  if (word(at) === 'no' && figureWords.has(word(at + 1)))
    return { own: [at], value: { negates: [at + 1] } };
  // In "everything but gas" the phrase begins before the word that leaves something out.
  const phrase = denialWords.find(
    question,
    at,
    ({ end, meaning }) =>
      end <= sentence.end &&
      (meaning !== 'before-item' || isItem(sentence, at, end)) &&
      // "July minus June" is a difference, which the operations tagger reads. "2026 less January"
      // leaves a month out.
      !(
        /^(minus|less)$/.test(word(at)) &&
        kindOf(sentence, end) === 'time' &&
        !isPartOfYear(sentence, at, end)
      ),
  );
  if (!phrase) return undefined;
  return {
    own: range(at, phrase.end),
    value: { negates: phrase.meaning === 'nothing' ? [] : reach(sentence, phrase.end) },
  };
}

/** "2026 less January", but not "July 2026 minus June 2026" and "2026 minus 2025". */
const isPartOfYear = (sentence: Sentence, at: number, end: number): boolean =>
  /^20\d\d$/.test(sentence.word(at - 1)) &&
  !sentence.isTime(at - 2) &&
  !/\d/.test(sentence.word(at - 2) + sentence.word(end));

/** Something that has a figure or a date: "no June", "less flaring", but not "no problem". */
function isItem(sentence: Sentence, at: number, from: number): boolean {
  let next = from;
  while (/^(the|in|for|of|all|any)$/.test(sentence.word(next))) next++;
  const isBeside = next < sentence.end && !/[,;:]/.test(sentence.gap(from));
  if (sentence.word(at) === 'w' && sentence.gap(at + 1) !== '/') return false;
  const kind = kindOf(sentence, next);
  return isBeside && kind !== 'other' && !/^(previous|past)$/.test(sentence.word(next));
}

const kindOf = (sentence: Sentence, at: number): 'time' | 'figure' | 'other' => {
  const number = sentence.question.tokens[at]?.number;
  if (sentence.isTime(at) || (number !== undefined && number >= 1900)) return 'time';
  return sentence.isMeasured(at) ? 'figure' : 'other';
};

/** "Which month except June was the highest": the rest is about what is left. */
const endsAt =
  /^(but|then|nor|what|which|how|why|when|where|who|is|are|was|were|has|have|had|do|does|did|show|give|tell|list|compare|plot)$/;
const small = /^(in|for|on|at|during|the|of|from|to)$/;

/**
 * The words that are left out. A list goes on after "and", "or" and a comma, as long as its items
 * are of one kind: "not June and July", but not "not June, and gas in July".
 */
function reach(sentence: Sentence, start: number): number[] {
  const { end } = sentence;
  const word = (at: number) => sentence.word(at);
  const item = (at: number) => {
    let next = at;
    while (small.test(word(next))) next++;
    return next;
  };
  const first = item(start);
  const kind = kindOf(sentence, first);
  let at = first + 1;
  for (; at < end; at++) {
    if (endsAt.test(word(at))) break;
    const isComma = /[,:()]/.test(sentence.gap(at));
    const isJoined = /^(and|or)$/.test(word(at));
    const next = item(at + Number(isJoined));
    const isSameKind = kindOf(sentence, next) === kind && next < end;
    if (isComma && !isJoined) {
      // "Without May, June and July" is one list. "Not in May, in June" is not.
      if (!isSameKind || !isListed(sentence, next)) break;
    } else if (isJoined || (small.test(word(at)) && !/^(of|the)$/.test(word(at)))) {
      if (!isSameKind || (kind === 'other' && !isJoined)) break;
    }
  }
  return range(start, at);
}

/** "And" or "or" follows before the next comma that ends the list. */
function isListed(sentence: Sentence, from: number): boolean {
  for (let at = from + 1; at < sentence.end; at++) {
    if (/^(and|or)$/.test(sentence.word(at))) return true;
    if (small.test(sentence.word(at))) return false;
  }
  return false;
}
