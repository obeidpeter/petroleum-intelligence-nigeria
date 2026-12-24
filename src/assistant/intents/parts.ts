// A message can ask for two things: "What was oil production in June, and who is the minister?" An
// intent that answers one of them uses this to name the other as not answered.
import type { Draft, Question, TaggedQuestion, Token } from '../contract.ts';
import { listOf } from '../respond/words.ts';
import { surfaceOf } from '../taggers/span.ts';

const joins = /^(and|also|then|plus|but)$/;
const starts =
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
      ((isJoin || token.gap.includes(',')) && starts.test(next?.text ?? ''));
    const part = parts.at(-1);
    // In "and also print" the part has started with the first word.
    const hasStarted = part?.every(({ text }) => joins.test(text));
    if (!part || (isNew && !hasStarted)) parts.push([token]);
    else part.push(token);
  });
  return parts;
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
    .map((part) => part.slice(part.findIndex(({ text }) => !joins.test(text))));
  if (!others.length) return [];
  const names = listOf(others.map((part) => `"${surfaceOf(question, part)}"`));
  return [
    {
      type: 'text',
      label: 'Not answered here',
      text: `${names}. Ask ${others.length > 1 ? 'each of these' : 'this'} on its own.`,
    },
  ];
}
