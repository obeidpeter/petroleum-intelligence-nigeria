// What to say when no intent may answer. It names the words that stood in the way and links what was
// recognised, so the visitor can go on from there or put the question differently.
import type {
  Context,
  Draft,
  Option,
  ParsedQuery,
  Span,
  TaggedQuestion,
  Token,
} from '../contract.ts';
import { linksToNamed } from '../respond/links.ts';
import { listOf, nameInText, noFigureFor, questionFor } from '../respond/words.ts';
import { spansOf, surfaceOf } from '../taggers/span.ts';
import { account, type LeftOver, type Obstacle } from './index.ts';

type Explain = (words: string) => string;
const explanations: Record<Obstacle, Explain> = {
  time: (words) => `The assistant could not tell which months ${words} means here.`,
  operation: (words) => `The assistant cannot work out ${words} for this.`,
  question: (words) => `The assistant has no answer to ${words} here.`,
  dimension: (words) => `The figures here cannot be narrowed down to ${words}.`,
  unknown: (words) => `The assistant does not know what ${words} means here.`,
};
const priceOrStock =
  'A product without a word such as "production" or "sales" could mean its price or what is left in the ground.';

const quote = (words: string) => `"${words}"`;
const unique = <Item>(items: readonly Item[]) => [...new Set(items)];

const emptyQuery = (measures: string[] = []): ParsedQuery => ({
  intent: 'none',
  operation: 'none',
  measures,
  periods: [],
  entities: [],
});

/** The measures that the question names without doubt. */
const measuresIn = (question: TaggedQuestion): string[] =>
  unique(
    spansOf(question, 'measure').flatMap(({ value }) =>
      value.ids.length === 1 && !value.partial ? value.ids : [],
    ),
  );

/** A figure, a month or a calculation that was read. It may not go with the rest of the question. */
const isRead = ({ span }: LeftOver): boolean =>
  (span?.type === 'measure' && !span.value.partial) ||
  (span?.type === 'period' && span.value.form !== 'unread') ||
  (span?.type === 'operation' && span.value.name !== 'unsupported') ||
  (span?.type === 'entity' && span.value.kind === 'term');

/**
 * For a question with words that no answer takes into account. `lacking` is the name of a figure that
 * the site does not have: "diesel exports".
 */
export function refuse(
  question: TaggedQuestion,
  all: readonly LeftOver[],
  context: Context,
  lacking?: readonly Token[],
): Draft {
  const measures = measuresIn(question);
  const isLacking = lacking !== undefined && !measures.length;
  const strange = all.filter((item) => !isRead(item));
  const blocking = strange.length ? strange : all;
  // "Yesterday", "5 June", "this week": understood, but the figures are monthly.
  const days = measures.length ? blocking.filter(dayIn) : [];
  const kinds = new Map<Obstacle, string[]>();
  for (const item of blocking)
    if (!days.includes(item))
      kinds.set(item.obstacle, unique([...(kinds.get(item.obstacle) ?? []), quote(item.surface)]));
  const namesOf = (items: readonly LeftOver[]) =>
    listOf(unique(items.map(({ surface }) => quote(surface))));
  const isAboutPrice = blocking.some(
    ({ span }) => span?.type === 'question' && span.value.word === 'how-much-is',
  );
  const explain = ([kind, list]: [Obstacle, string[]]) =>
    // Without a measure there are no figures to narrow down.
    (kind === 'dimension' && !measures.length ? explanations.question : explanations[kind])(
      listOf(list),
    );
  const isOnlyDays = days.length > 0 && days.length === blocking.length;
  const [day, another] = days;
  return {
    kind: 'not_covered',
    title: isLacking
      ? noFigureFor(surfaceOf(question, lacking))
      : isOnlyDays
        ? 'The figures are for whole months'
        : strange.length
          ? 'Part of the question was not understood'
          : 'This site has no answer to all of this together',
    reading: isLacking
      ? 'A figure that this site does not have.'
      : isOnlyDays
        ? `No figure is given, because ${namesOf(days)} ${another ? 'are not whole months' : 'is not a whole month'}.`
        : strange.length
          ? `The assistant did not understand ${namesOf(blocking)}, so it gives no ${measures.length ? 'figure' : 'answer'}.`
          : `The assistant knows ${namesOf(blocking)}, but cannot put them together.`,
    query: emptyQuery(measures),
    blocks: [
      ...(isLacking
        ? [
            {
              type: 'text' as const,
              label: 'Why',
              text: 'It is not among the national monthly figures that this site has.',
            },
          ]
        : !strange.length
          ? [
              {
                type: 'text' as const,
                label: 'Why',
                text: 'Each of them is known here, but not all of them in one question. Ask for one figure and one time.',
              },
            ]
          : [
              {
                type: 'text' as const,
                label: 'What stood in the way',
                text: [
                  ...(day
                    ? [`The figures are monthly, so there is none for ${namesOf(days)}.`]
                    : []),
                  ...[...kinds].map(explain),
                  ...(isAboutPrice ? [priceOrStock] : []),
                ].join(' '),
              },
              ...understood(question, blocking),
            ]),
      ...whatToAsk(
        isLacking ? closestTo(question) : measures,
        context,
        day && !another ? dayIn(day)?.month : undefined,
      ),
    ],
    links: linksToNamed(question, context),
  };
}

/** What the site has about the same product or the same activity. */
const closestTo = (question: TaggedQuestion): string[] =>
  unique(spansOf(question, 'measure').flatMap(({ value }) => value.ids)).slice(0, 5);

/** What a day, a week or a part of a month says, when that is what stood in the way. */
const dayIn = ({ span }: LeftOver) =>
  span?.type === 'period' && span.value.form === 'unread' && span.value.finer
    ? span.value
    : undefined;

/** The measures and months that were recognised, so that the visitor knows what need not change. */
function understood(
  { spans }: TaggedQuestion,
  blocking: readonly LeftOver[],
): NonNullable<Draft['blocks']> {
  const lost = new Set(blocking.flatMap(({ tokens }) => tokens.map(({ index }) => index)));
  const names = spans
    .filter((span) => span.type === 'measure' || span.type === 'period')
    .filter((span) => !span.tokens.some((token) => lost.has(token)))
    .map(({ surface }) => quote(surface));
  return names.length
    ? [{ type: 'text', label: 'What was understood', text: `${listOf(unique(names))}.` }]
    : [];
}

/** `month` is the one in which a day of the question lies. */
function whatToAsk(
  ids: readonly string[],
  { measures }: Context,
  month?: string,
): NonNullable<Draft['blocks']> {
  const own = ids.flatMap((id) => measures.get(id)?.measure ?? []);
  const [only, another] = own;
  if (!only) return [];
  const names = listOf(own.map(nameInText));
  const example =
    month && !another ? [`For the whole month, ask "${questionFor(only, month)}"`] : [];
  return [
    {
      type: 'text',
      label: 'What you can ask',
      text: [`The site has national figures by month for ${names}.`, ...example].join(' '),
    },
  ];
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
    reading: `${quote(token.surface)} could be another word.`,
    query: emptyQuery(),
    options,
  };
}

/** For a question that no intent wanted, although nothing in it was left out. */
export function notUnderstood(question: TaggedQuestion, context: Context): Draft {
  const { blocking } = account(question, { uses: [] });
  if (!blocking.length)
    return {
      kind: 'help',
      title: 'Ask about petroleum in Nigeria',
      reading: 'The question names no subject.',
      query: emptyQuery(),
    };
  const words = blocking.flatMap(({ tokens }) => tokens);
  const measures = measuresIn(question);
  const known = question.spans.filter(
    ({ type }: Span) => !['question', 'operation', 'polarity'].includes(type),
  );
  return {
    kind: 'not_covered',
    title: 'No answer was found',
    reading: `This site has no answer that fits ${quote(surfaceOf(question, words))}.`,
    query: emptyQuery(measures),
    blocks: [
      {
        type: 'text',
        label: 'Why',
        text: known.length
          ? `The assistant knows ${listOf(unique(known.map(({ surface }) => quote(surface))))}, but has no single answer for the question.`
          : 'The assistant knows none of the words that say what the question is about.',
      },
      ...whatToAsk(measures, context),
    ],
    links: linksToNamed(question, context),
  };
}
