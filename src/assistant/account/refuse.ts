// What to say when no intent may answer. It names the words that stood in the way and links what was
// recognised, so the visitor can go on from there or put the question differently.
import type { Context, Draft, Option, ParsedQuery, Span, TaggedQuestion } from '../contract.ts';
import { smallWords } from '../lexicon/words.ts';
import { linkToRecord } from '../respond/links.ts';
import { listOf, nameInText } from '../respond/words.ts';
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

/** Links to the records that the question names. Measures get theirs in respond(). */
function linksIn({ spans }: TaggedQuestion, context: Context): NonNullable<Draft['links']> {
  const links = spans.flatMap((span) => {
    if (span.confidence < 0.5) return [];
    const [kind, ids]: [Parameters<typeof linkToRecord>[0], readonly string[]] | [undefined, []] =
      span.type === 'entity'
        ? [span.value.kind, span.value.ids]
        : span.type === 'place' && span.value.kind === 'state'
          ? ['state', [span.value.id]]
          : [undefined, []];
    const [id, ...others] = ids;
    return (kind && id !== undefined && !others.length && linkToRecord(kind, id, context)) || [];
  });
  return [...new Map(links.map((link) => [link.to, link])).values()].slice(0, 4);
}

/** For a question with words that no answer takes into account. */
export function refuse(
  question: TaggedQuestion,
  blocking: readonly LeftOver[],
  context: Context,
): Draft {
  const kinds = new Map<Obstacle, string[]>();
  for (const { obstacle, surface } of blocking)
    kinds.set(obstacle, unique([...(kinds.get(obstacle) ?? []), quote(surface)]));
  const words = listOf(unique(blocking.map(({ surface }) => quote(surface))));
  const measures = measuresIn(question);
  const isAboutPrice = blocking.some(
    ({ span }) => span?.type === 'question' && span.value.word === 'how-much-is',
  );
  const explain = ([kind, list]: [Obstacle, string[]]) =>
    // Without a measure there are no figures to narrow down.
    (kind === 'dimension' && !measures.length ? explanations.question : explanations[kind])(
      listOf(list),
    );
  return {
    kind: 'not_covered',
    title: 'Part of the question was not understood',
    reading: `No ${measures.length ? 'figure' : 'answer'} is given, because ${words} would have been left out.`,
    query: emptyQuery(measures),
    blocks: [
      {
        type: 'text',
        label: 'What stood in the way',
        text: [...[...kinds].map(explain), ...(isAboutPrice ? [priceOrStock] : [])].join(' '),
      },
      ...understood(question, blocking),
      ...whatToAsk(measures, context),
    ],
    links: linksIn(question, context),
  };
}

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

function whatToAsk(ids: readonly string[], { measures }: Context): NonNullable<Draft['blocks']> {
  const names = ids.flatMap((id) => measures.get(id)?.measure ?? []).map(nameInText);
  return names.length
    ? [
        {
          type: 'text',
          label: 'What you can ask',
          text: `The site has national figures by month for ${listOf(names)}.`,
        },
      ]
    : [];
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
  if (!account(question, { uses: [] }).blocking.length)
    return {
      kind: 'help',
      title: 'Ask about petroleum in Nigeria',
      reading: 'The question names no subject.',
      query: emptyQuery(),
    };
  const words = question.tokens.filter(({ text }) => !smallWords.has(text));
  const measures = measuresIn(question);
  const known = question.spans.filter(
    ({ type }: Span) => !['question', 'operation', 'polarity'].includes(type),
  );
  return {
    kind: 'not_covered',
    title: 'No answer was found',
    reading: `This site has no answer that fits ${quote(surfaceOf(question, words.length ? words : question.tokens))}.`,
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
    links: linksIn(question, context),
  };
}
