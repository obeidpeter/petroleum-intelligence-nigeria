// What to say when no intent may answer: the words that stood in the way, in one sentence, a question
// that has an answer, and links to what was recognised.
import type {
  Context,
  Draft,
  DraftBlock,
  Option,
  ParsedQuery,
  Span,
  TaggedQuestion,
  Token,
} from '../contract.ts';
import { linksToNamed } from '../respond/links.ts';
import { listOf, noFigureFor, questionFor } from '../respond/words.ts';
import { spansOf, surfaceOf } from '../taggers/span.ts';
import { formatPeriod } from '../../shared/periods.ts';
import { unique } from '../../shared/unique.ts';
import { closestTexts } from './closest.ts';
import { account, type LeftOver, type Obstacle } from './index.ts';
import { noQuery, prose } from '../respond/blocks.ts';
import { nearby } from './nearby.ts';
import { onRecord } from './on-record.ts';

const explanations: Record<Exclude<Obstacle, 'unknown'>, (words: string) => string> = {
  time: (words) => `The assistant could not tell which months ${words} means here.`,
  operation: (words) => `The assistant cannot work out ${words} for this.`,
  question: (words) => `The assistant has no answer to ${words} here.`,
  dimension: (words) => `The figures here cannot be narrowed down to ${words}.`,
};
const priceOrStock =
  'A product without a word such as "production" or "sales" could mean its price or what is left in the ground.';

const quote = (words: string) => `"${words}"`;

/** The question as it was typed. A long one would only repeat what stands above the answer. */
const asked = ({ original }: TaggedQuestion): string => {
  const text = original.trim().replace(/\s+/g, ' ');
  return text.length > 120 ? 'the question' : quote(text);
};

const mayDiffer = 'So what comes closest on this site may be about something else.';

const emptyQuery = (measures: string[] = []): ParsedQuery => ({
  ...noQuery,
  measures,
});

/** The measures that the question names without doubt. */
const measuresIn = (q: TaggedQuestion): string[] =>
  unique(
    spansOf(q, 'measure').flatMap(({ value }) =>
      value.ids.length === 1 && !value.partial ? value.ids : [],
    ),
  );

/**
 * A figure, a month, a name or a calculation that was read. It may not go with the rest of the
 * question. Beside a figure, the name of a company or of a site is what the figure lacks.
 */
const isRead = ({ span }: LeftOver, isFigure: boolean): boolean =>
  (span?.type === 'measure' && !span.value.partial) ||
  (span?.type === 'period' && span.value.form !== 'unread') ||
  (span?.type === 'operation' && span.value.name !== 'unsupported') ||
  (span?.type === 'entity' && (!isFigure || span.value.kind === 'term'));

/**
 * For a question with words that no answer takes into account. `lacking` is the name of a figure that
 * the site does not have: "diesel exports".
 */
export function refuse(
  q: TaggedQuestion,
  all: readonly LeftOver[],
  ctx: Context,
  lacking?: readonly Token[],
): Draft {
  const measures = measuresIn(q);
  const isLacking = lacking !== undefined && !measures.length;
  const strange = all.filter((item) => !isRead(item, measures.length > 0));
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
  const isOnlyDays = days.length > 0 && days.length === blocking.length;
  const [day, another] = days;
  // The line above names the words. What is not known has no other reason.
  const reasons = [
    ...(day ? [`The figures are monthly, so there is none for ${namesOf(days)}.`] : []),
    ...[...kinds].flatMap(([kind, list]) =>
      measures.length && kind !== 'unknown' ? explanations[kind](listOf(list)) : [],
    ),
    ...(isAboutPrice ? [priceOrStock] : []),
  ].join(' ');
  const [time] = spansOf(q, 'period').flatMap(({ value }) =>
    value.form === 'month' ? value.month : value.form === 'span' ? (value.label ?? []) : [],
  );
  const closest = isLacking || isOnlyDays || !strange.length ? undefined : closestTexts(q, ctx);
  if (closest)
    return {
      kind: 'not_covered',
      reading: `The assistant could not use ${namesOf(blocking)}. ${mayDiffer}`,
      query: emptyQuery(),
      ...closest,
      links: [...closest.links, ...linksToNamed(q, ctx)],
    };
  const known = isLacking || isOnlyDays ? undefined : onRecord(q, ctx);
  const pages = isLacking || isOnlyDays ? undefined : nearby(q, ctx);
  return {
    kind: 'not_covered',
    title: isLacking
      ? noFigureFor(surfaceOf(q, lacking))
      : isOnlyDays
        ? 'The figures are for whole months'
        : strange.length
          ? (known?.title ?? 'No answer was found to all of this')
          : 'This site has no answer to all of this together',
    reading: isLacking
      ? 'A figure that this site does not have.'
      : isOnlyDays
        ? `No figure is given, because ${namesOf(days)} ${another ? 'are not whole months' : 'is not a whole month'}.`
        : strange.length
          ? `The assistant could not use ${namesOf(blocking)}, so it gives no ${measures.length ? 'figure' : 'answer'}.`
          : `The assistant knows ${namesOf(blocking)}, but cannot put them together.`,
    query: emptyQuery(measures),
    blocks: withPages(pages, [
      ...(known?.blocks ?? []),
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
          : reasons
            ? [prose('What stood in the way', reasons)]
            : []),
      ...((known ?? pages) && !measures.length
        ? []
        : whatToAsk(
            isLacking ? closestTo(q) : measures,
            ctx,
            day && !another ? dayIn(day)?.month : time,
          )),
    ]),
    cites: known?.cites ?? [],
    links: linksToNamed(q, ctx),
  };
}

/** The pages follow the first block: on a phone, whatever comes later stands below the sources. */
const withPages = (pages: DraftBlock | undefined, [first, ...others]: readonly DraftBlock[]) =>
  [first, pages, ...others].filter((block) => block !== undefined);

/** What the site has about the same product or the same activity. */
const closestTo = (q: TaggedQuestion): string[] =>
  unique(spansOf(q, 'measure').flatMap(({ value }) => value.ids)).slice(0, 5);

/** What a day, a week or a part of a month says, when that is what stood in the way. */
const dayIn = ({ span }: LeftOver) =>
  span?.type === 'period' && span.value.form === 'unread' && span.value.finer
    ? span.value
    : undefined;

/**
 * The label of the block that ends a refusal with a question to ask. The worker puts a better
 * question there when it has one, see src/worker/understanding/index.ts.
 */
export const toAsk = 'What you can ask';

/** A question like this one that has an answer, with the month or the year that the question names. */
function whatToAsk(
  ids: readonly string[],
  { measures }: Context,
  time = '',
): NonNullable<Draft['blocks']> {
  const [view] = ids.flatMap((id) => measures.get(id) ?? []);
  const month = view?.points.has(time) ? time : view?.latest;
  if (!view || !month)
    return [
      prose(
        toAsk,
        'Please try other words. The site has monthly figures, a map of facilities, permits and fees, the rules of the Petroleum Industry Act and the meaning of terms.',
      ),
    ];
  const example = questionFor(view.measure, month);
  const isYear = /^20\d\d$/.test(time) && [...view.points.keys()].some((it) => it.startsWith(time));
  return [
    prose(
      toAsk,
      `The site has national figures by month. For example, ask "${isYear ? example.replace(formatPeriod(month), time) : example}"`,
    ),
  ];
}

/** For a word that is misspelt and could be several others: the question again with each of them. */
export function askWhichWord(q: TaggedQuestion): Draft | undefined {
  const token = q.tokens.find((item) => item.candidates);
  if (!token?.candidates) return undefined;
  const { original } = q;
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
export function notUnderstood(q: TaggedQuestion, ctx: Context): Draft {
  const { blocking } = account(q, { uses: [] });
  if (!blocking.length)
    return {
      kind: 'help',
      title: 'Ask about petroleum in Nigeria',
      reading: 'The question names no subject.',
      query: emptyQuery(),
    };
  const closest = closestTexts(q, ctx);
  if (closest)
    return {
      kind: 'not_covered',
      reading: `This site has no answer that fits all of ${asked(q)}. ${mayDiffer}`,
      query: emptyQuery(),
      ...closest,
      links: [...closest.links, ...linksToNamed(q, ctx)],
    };
  const measures = measuresIn(q);
  const known = q.spans.filter(
    ({ type }: Span) => !['question', 'operation', 'polarity'].includes(type),
  );
  const records = onRecord(q, ctx);
  const pages = nearby(q, ctx);
  return {
    kind: 'not_covered',
    title: records?.title ?? 'No answer was found',
    reading: `This site has no answer that fits ${asked(q)}.`,
    query: emptyQuery(measures),
    blocks: withPages(pages, [
      ...(records?.blocks ?? []),
      prose(
        'Why',
        known.length
          ? `The assistant knows ${listOf(unique(known.map(({ surface }) => quote(surface))))}, but has no single answer for the question.`
          : 'The assistant knows none of the words that say what the question is about.',
      ),
      ...((records ?? pages) && !measures.length ? [] : whatToAsk(measures, ctx)),
    ]),
    cites: records?.cites ?? [],
    links: linksToNamed(q, ctx),
  };
}
