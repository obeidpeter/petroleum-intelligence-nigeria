// A message can ask for two things: "What was oil production in June, and who is the minister?" An
// intent that answers one of them uses this to name the other as not answered.
import type { Block, Draft, Question, TaggedQuestion, Token } from '../contract.ts';
import { textBlock } from '../respond/blocks.ts';
import { listOf } from '../respond/words.ts';
import { surfaceOf } from '../taggers/span.ts';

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
    const next = tokens.slice(index).find(({ text }) => !joins.test(text));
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
const surfaceIn = (question: Question, part: readonly Token[]): string =>
  surfaceOf(question, part.slice(part.findIndex(({ text }) => !joins.test(text))));

/**
 * A message with several questions, as the first one and those after it. Undefined when a part is
 * no question of its own: "in Rivers, what was" and "only crude oil" and "which company" say more
 * about the other part, and it must not be answered without them.
 */
export function firstOf(question: Question): { first: string; others: string[] } | undefined {
  const [first, ...others] = partsOf(question);
  const isQuestion = (part: Token[]) => {
    const [word, ...rest] = part.filter(({ text }) => !joins.test(text));
    return partStart.test(word?.text ?? '') && rest.length > 1;
  };
  return first && isQuestion(first) && others.length && others.every(isQuestion)
    ? { first: surfaceIn(question, first), others: others.map((part) => surfaceIn(question, part)) }
    : undefined;
}

/** Says which questions of a message a reply leaves out. `answered` has the words it is about. */
export function notAnswered(
  question: TaggedQuestion,
  answered: ReadonlySet<number>,
): NonNullable<Draft['blocks']> {
  const others = partsOf(question)
    .filter((part) => !part.some(({ index }) => answered.has(index)))
    // "How come?" and "I need it for school" are no questions of their own.
    .filter((part) =>
      question.spans.some(
        ({ type, tokens }) =>
          ['measure', 'entity', 'topic'].includes(type) &&
          part.some(({ index }) => tokens.includes(index)),
      ),
    )
    .map((part) => surfaceIn(question, part));
  return others.length ? [leftOut(others)] : [];
}

export const leftOut = (questions: readonly string[]): Block =>
  textBlock(
    'Not answered here',
    `${listOf(questions.map((text) => `"${text}"`))}. Ask ${questions.length > 1 ? 'each of these' : 'this'} on its own.`,
  );
