// A message can ask for two things: "What was oil production in June, and who is the minister?" An
// intent that answers one of them uses this to name the other as not answered.
import type { Block, Draft, Question, TaggedQuestion, Token } from '../contract.ts';
import { prose } from '../respond/blocks.ts';
import { listOf } from '../respond/words.ts';
import { surfaceOf, hasWord } from '../taggers/span.ts';

const joins = /^(and|also|then|plus|but)$/;
const partStart =
  /^(what|how|who|whose|which|where|when|why|is|are|was|were|can|could|do|does|did|will|should|show|give|print|tell|list|compare|explain|export)$/;

/** "Print restricted.json" is one sentence. */
const fileEndings = /^(json|csv|xlsx?|pdf|docx?|txt|md|ts|js|html?)$/;

/** The parts of a message that can be questions of their own, each as its words. */
export function partsOf({ tokens }: Question): Token[][] {
  const parts: Token[][] = [];
  tokens.forEach((token, index) => {
    const isJoin = joins.test(token.text);
    const next = tokens.slice(index, index + 4).find(({ text }) => !joins.test(text));
    const isNew =
      /[;?!]/.test(token.gap) ||
      (token.gap.includes('.') && !fileEndings.test(token.text)) ||
      ((isJoin || token.gap.includes(',')) && partStart.test(next?.text ?? ''));
    const part = parts.at(-1);
    // In "and also print" the part has started with the first word.
    const hasStarted = part?.every(({ text }) => joins.test(text));
    if (!part || (isNew && !hasStarted)) parts.push([token]);
    else part.push(token);
  });
  return parts;
}

/** The words of a part as they were written, without the word that joins it to the one before. */
const surfaceIn = (q: Question, part: readonly Token[]): string =>
  surfaceOf(q, part.slice(part.findIndex(({ text }) => !joins.test(text))));

/**
 * A message with several questions, as the first one and those after it. Undefined when a part is
 * no question of its own: "in Rivers, what was" and "only crude oil" and "which company" say more
 * about the other part, and it must not be answered without them.
 */
export function firstOf(q: Question): { first: string; others: string[] } | undefined {
  const [first, ...others] = partsOf(q);
  const isQuestion = (part: Token[]) => {
    const [word, ...rest] = part.filter(({ text }) => !joins.test(text));
    return partStart.test(word?.text ?? '') && rest.length > 1;
  };
  return first && isQuestion(first) && others.length && others.every(isQuestion)
    ? { first: surfaceIn(q, first), others: others.map((part) => surfaceIn(q, part)) }
    : undefined;
}

/** What a sentence must not have in it to be left aside: it could say which figure is meant. */
const narrowing = /^(period|place|unit|operation|polarity)$/;
const limiting =
  /^(without|only|just|except|excluding|including|instead|ignore|forget|not|net|gross)$/;
/** "By contractor" and "before tax" are no sentences, and limit the question after them. */
const verbs =
  /^(is|are|am|was|were|has|have|had|need|want|wants|said|says|heard|read|lost|got|gets?|told|cheated|live|work)$/;

/**
 * "Fuel is scarce here. How many days of petrol are in stock?" as what is said and what is asked.
 * Undefined when the question leans on what was said, or that could narrow it down.
 */
export function afterStatement(q: TaggedQuestion): { said: string; question: string } | undefined {
  const parts = partsOf(q);
  const last = parts.pop();
  const [first] = last ?? [];
  const before = parts.flat();
  const spans = q.spans.filter(({ tokens }) => before.some(({ index }) => tokens.includes(index)));
  return first &&
    before.length &&
    /[.!]/.test(first.gap) &&
    partStart.test(first.text) &&
    !hasWord(last!, /^(it|its|that|this|they|them|their|one|those|there|we|our|us|my|then)$/) &&
    hasWord(before, verbs) &&
    !before.some(({ number, text }) => number !== undefined || limiting.test(text)) &&
    !spans.some(
      ({ type, value }) =>
        narrowing.test(type) || (type === 'entity' && /^(body|asset|block)$/.test(value.kind)),
    )
    ? { said: surfaceIn(q, before), question: surfaceIn(q, last!) }
    : undefined;
}

/** Says which questions of a message a reply leaves out. `answered` has the words it is about. */
export function notAnswered(
  q: TaggedQuestion,
  answered: ReadonlySet<number>,
): NonNullable<Draft['blocks']> {
  const others = partsOf(q)
    .filter((part) => !part.some(({ index }) => answered.has(index)))
    // "How come?" and "I need it for school" are no questions of their own.
    .filter((part) =>
      q.spans.some(
        ({ type, tokens }) =>
          ['measure', 'entity', 'topic'].includes(type) &&
          part.some(({ index }) => tokens.includes(index)),
      ),
    )
    .map((part) => surfaceIn(q, part));
  return others.length ? [leftOut(others)] : [];
}

export const leftOut = (questions: readonly string[]): Block =>
  prose(
    'Not answered here',
    `${listOf(questions.map((text) => `"${text}"`))}. Ask ${questions.length > 1 ? 'each of these' : 'this'} on its own.`,
  );
