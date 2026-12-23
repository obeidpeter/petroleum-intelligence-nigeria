// What to say when no intent may answer. It names the words that stood in the way, so the visitor
// can put the question differently.
import type { Context, Draft, Option, ParsedQuery, TaggedQuestion } from '../contract.ts';
import { ignorableWords } from '../lexicon/words.ts';
import { listOf, lowerFirst } from '../respond/words.ts';
import { spansOf, surfaceOf } from '../taggers/span.ts';
import type { LeftOver, Obstacle } from './index.ts';

const explanations: Record<Obstacle, (words: string) => string> = {
  time: (words) => `The assistant could not tell which months ${words} means here.`,
  operation: (words) => `The assistant cannot work out ${words} for this.`,
  dimension: (words) => `The figures here cannot be narrowed down to ${words}.`,
  unknown: (words) => `The assistant does not know what ${words} means here.`,
};

const quote = (words: string) => `"${words}"`;

const emptyQuery = (measures: string[] = []): ParsedQuery => ({
  intent: 'none',
  operation: 'none',
  measures,
  periods: [],
  entities: [],
});

/** For a question that an intent wanted, and that has words the intent does not take into account. */
export function refuse(
  question: TaggedQuestion,
  blocking: readonly LeftOver[],
  { measures }: Context,
): Draft {
  const kinds = new Map<Obstacle, string[]>();
  for (const { obstacle, surface } of blocking)
    kinds.set(obstacle, [...(kinds.get(obstacle) ?? []), quote(surface)]);
  const words = listOf([...new Set(blocking.map(({ surface }) => quote(surface)))]);
  // A measure that was recognised is still worth a link.
  const named = [
    ...new Set(
      spansOf(question, 'measure').flatMap(({ value }) =>
        value.ids.length === 1 ? value.ids : [],
      ),
    ),
  ];
  return {
    kind: 'not_covered',
    title: 'Part of the question was not understood',
    reading: `No figure is given, because ${words} would have been left out.`,
    query: emptyQuery(named),
    blocks: [
      {
        type: 'text',
        label: 'What stood in the way',
        text: [...kinds].map(([kind, list]) => explanations[kind](listOf(list))).join(' '),
      },
      ...(named.length
        ? [
            {
              type: 'text' as const,
              label: 'What you can ask',
              text: `The site has national figures by month for ${listOf(
                named.map((id) => lowerFirst(measures.get(id)?.measure.name ?? id)),
              )}.`,
            },
          ]
        : []),
    ],
  };
}

/** For a word that is misspelt and could be several others: the question again with each of them. */
export function askWhichWord(question: TaggedQuestion): Draft | undefined {
  const token = question.tokens.find((item) => item.candidates);
  if (!token?.candidates) return undefined;
  const { original } = question;
  const options = token.candidates.slice(0, 4).map((word): Option => ({
    label: word,
    question: original.slice(0, token.start) + word + original.slice(token.end),
  }));
  return {
    kind: 'clarify',
    title: `Which word did you mean by ${quote(token.surface)}?`,
    reading: `${quote(token.surface)} could be ${listOf(
      options.map(({ label }) => label),
      'or',
    )}.`,
    query: emptyQuery(),
    options,
  };
}

/** For a question that no intent wanted. */
export function notUnderstood(question: TaggedQuestion): Draft {
  const words = question.tokens.filter(({ text }) => !ignorableWords.has(text));
  return words.length
    ? {
        kind: 'not_covered',
        title: 'No answer was found',
        reading: `This site has no answer that fits ${quote(surfaceOf(question, words))}.`,
        query: emptyQuery(),
      }
    : {
        kind: 'help',
        title: 'Ask about petroleum in Nigeria',
        reading: 'The question names no subject.',
        query: emptyQuery(),
      };
}
