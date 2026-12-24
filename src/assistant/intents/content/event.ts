// One event of the calendar: when it is next due, how many days are left, and what the date rests on.
import type { Context, DraftBlock, TaggedQuestion, Token } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { listOf, recordHeadline, upperFirst } from '../../respond/words.ts';
import { nextDates, type EventDate } from '../../../shared/calendar.ts';
import { daysBetween, formatDate } from '../../../shared/format.ts';
import { addDays } from '../../../shared/freshness.ts';
import type { Entity } from '../../../shared/types.ts';
import { contentQuery, stepFor, takenIn, textBlock, type Reply } from '../reply.ts';
import { wordsOf, type Passage } from '../passages.ts';
import { askedTime } from '../dates.ts';

/** A date that has just passed is worth a word, because the visitor may have missed it. */
const recent = 45;

const inDays = (days: number): string =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;

/** "14 January 2027", "2 February 2027 to 15 April 2027". */
const dayText = ({ date, endDate }: EventDate): string =>
  endDate ? `${formatDate(date)} to ${formatDate(endDate)}` : formatDate(date);

const isPlan = ({ kind, certainty }: Entity.Event) =>
  certainty === 'expected' && kind === 'licensing';

/** "by 14 January 2027", "before 1 February 2027, so 31 January 2027 is the last safe day". */
function whenText({ deadline }: Entity.Event, day: EventDate): string {
  if (deadline !== 'before') return `${deadline} ${dayText(day)}`;
  return `before ${formatDate(day.date)}, so the last safe day is ${formatDate(day.lastSafeDay)}`;
}

/** When the event is next, as whole sentences. The first one is the answer. */
function sayWhen(event: Entity.Event, now: string, wantsNext: boolean, wantsEnd: boolean): string {
  const [next] = nextDates(event, now);
  const [before] = nextDates(event, addDays(now, -recent));
  const passed = event.yearly && before && before.lastSafeDay < now ? before : undefined;
  if (!next) {
    const [only] = nextDates(event, event.date ?? now);
    if (only) return `${upperFirst(whenText(event, only))}. That day has passed.`;
    return `${event.rule ?? 'The rule names no day'}. So no date is shown here.`;
  }
  if (wantsEnd && next.endDate)
    return `The last day is ${formatDate(next.endDate)}, ${inDays(daysBetween(now, next.endDate))}. The period begins on ${formatDate(next.date)}.${isPlan(event) ? ' These dates are planned.' : ''}`;
  const verb = isPlan(event) ? 'Planned for' : event.kind === 'licensing' ? '' : 'Due';
  const day = isPlan(event) ? dayText(next) : whenText(event, next);
  const left = next.endDate
    ? next.date > now
      ? `starts ${inDays(daysBetween(now, next.date))}`
      : `ends ${inDays(daysBetween(now, next.endDate))}`
    : inDays(daysBetween(now, next.lastSafeDay));
  const main = upperFirst(`${verb} ${day}, ${next.endDate ? `which ${left}` : left}.`.trim());
  if (!passed || wantsNext) return main;
  return `This year’s day, ${formatDate(passed.date)}, has passed. The next one: ${main[0]?.toLowerCase()}${main.slice(1)}`;
}

/** Whether a day is in time: "Can I send it on the 15th?" */
function sayIfInTime(event: Entity.Event, day: string, now: string): string | undefined {
  const [nearest] = nextDates(
    event,
    addDays(day, -recent) > now ? addDays(day, -recent) : now,
    4,
  ).sort(
    (a, b) => Math.abs(daysBetween(day, a.lastSafeDay)) - Math.abs(daysBetween(day, b.lastSafeDay)),
  );
  if (!nearest) return undefined;
  const isLate = day > nearest.lastSafeDay;
  return `${formatDate(day)} is ${isLate ? 'too late' : 'in time'}: it is due ${whenText(event, nearest)}.`;
}

const eventNotes = (event: Entity.Event): string[] => [
  ...(event.rule ? [`${event.rule}.`] : []),
  ...(event.certainty === 'expected' && !isPlan(event)
    ? ['The calendar marks this date as not confirmed.']
    : []),
];

/**
 * A task of a licensing round has a day on which it opens and a day on which it closes. "When does
 * registration open?" asks for the first one, and "is registration still open?" for the last one.
 */
function stepAskedFor(event: Entity.Event, question: TaggedQuestion, { data }: Context) {
  const { round, task } = event;
  const text = wordsOf(question);
  const wantsFirst = /^when\b.*\b(opens?|starts?|begins?)\b/.test(text);
  const wantsLast = /\b(still|closed|over)\b|\bopen$/.test(text);
  if (!round || !task || !(wantsFirst || wantsLast)) return event;
  const steps = data.calendar
    .filter((it) => it.round === round && it.task === task)
    .sort((a, b) => ((a.date ?? '') < (b.date ?? '') ? -1 : 1));
  return steps.at(wantsFirst ? 0 : -1) ?? event;
}

/** Every event with the name that the question uses, the next one first. */
export function eventReply(
  question: TaggedQuestion,
  passage: Passage,
  alike: readonly Passage[],
  context: Context,
): Reply | undefined {
  const { data, now } = context;
  const score = stepFor(passage, question);
  const ids = sharedNames(question, passage) ?? alike.map(({ record }) => record.id);
  const found = data.calendar.filter(({ id }) => ids.includes(id));
  const named = [...new Set(found.map((event) => stepAskedFor(event, question, context)))];
  const events = named
    .map((event) => ({ event, day: nextDates(event, now)[0]?.lastSafeDay ?? '9999' }))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .map(({ event }) => event);
  const [first] = events;
  const asked = askedTime(question, now);
  const taken = score && takenIn(question, passage, context, asked?.words);
  const { tokens } = question;
  // "The 2027 licensing round" is not the round of 2026.
  const year = /^20\d\d/.exec(first?.title ?? '')?.[0];
  const isOtherYear = tokens.some(
    ({ index, text }) =>
      /^20\d\d$/.test(text) && text !== year && passage.titled.includes(index + 1),
  );
  // What lies behind is not in the calendar.
  const isPast = /^when (was|were|did)\b/.test(wordsOf(question));
  /** "How do I change the name on my licence" asks for no date, so words in common are chance. */
  const isAboutTime = tokens.some(({ text }) => timing.test(text));
  if (!first || !taken || isPast || (year && isOtherYear)) return undefined;
  /** "How long does a licence last": a date that has the word "licence" in it is no length. */
  const isLength = /\bhow long .*\b(lasts?|valid)\b/.test(wordsOf(question));
  if ((!isAboutTime || isLength) && !sharedNames(question, passage)) return undefined;
  const wantsNext = tokens.some(({ text }) => text === 'next');
  const wantsEnd = tokens.some(({ text }) =>
    /^(due|deadline|last|latest|by|ends?|closes?|closing|until|till)$/.test(text),
  );
  /** "When does a licence end", "at what time": the text says it, and the date is another one. */
  const verb = tokens.find(
    ({ index, text }) =>
      /^(ends?|expires?|lapses?|starts?|begins?)$/.test(text) && !passage.titled.includes(index),
  );
  const wantsTime = tokens.some(({ index, text }) => text === 'time' && isWhat(tokens[index - 1]));
  const spoken = textsOf(passage).find((text) =>
    wantsTime
      ? /\b[ap]\.m\./.test(text)
      : verb && dayInText.test(text) && text.includes(verb.text.replace(/s$/, '')),
  );
  const wantsWho =
    tokens[0]?.text === 'who' || tokens.some(({ text }) => /^(who|whom)$/.test(text));

  const blocksFor = (event: Entity.Event): DraftBlock[] => {
    const inTime = asked?.isDay ? sayIfInTime(event, asked.from, now) : undefined;
    const when = [inTime ?? sayWhen(event, now, wantsNext, wantsEnd), ...eventNotes(event)].join(
      ' ',
    );
    const who = `${event.appliesTo}.`.replace(/\.\.$/, '.');
    const [label, ...lines] = [
      ...(events.length < 2 && spoken ? [['', spoken] as const] : []),
      ...(wantsWho
        ? [['Who it applies to', who] as const, ['When', when] as const]
        : [['When', when] as const, ['Who it applies to', who] as const]),
      ['What it is about', event.text] as const,
    ];
    return [
      textBlock(event.title, label![1]),
      ...lines.map(([name, text]) => textBlock(name, text)),
    ];
  };
  const titles = events.map(({ title }) => title);
  return {
    score,
    reason: `an event of the calendar fits ${Math.round(passage.score * 100)}% of the question`,
    uses: question.spans.filter((span) => !span.optional),
    words: [
      ...taken.words!,
      ...(asked?.words ?? []),
      ...tokens.filter(({ text }) => timing.test(text)).map(({ index }) => index),
    ],
    loose: true,
    draft: {
      kind: 'answer',
      title: listOf(titles),
      reading: `${recordHeadline(listOf(titles), events.length > 1 ? 'calendar events' : 'calendar event')}. Today is ${formatDate(now)}.`,
      query: contentQuery(events.map(({ id }) => `event/${id}`)),
      blocks: events.flatMap(blocksFor),
      cites: events.flatMap(({ cites }) => cites),
      links: events.flatMap(({ id }) => linkToRecord('event', id, context) ?? []).slice(0, 1),
    },
  };
}

const dayInText =
  /\b\d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December)\b/;

const isWhat = (token?: Token) => /^(what|which)$/.test(token?.text ?? '');
const textsOf = ({ record }: Passage) => record.parts[0]?.sentences ?? [];

/** Words that ask about a date. */
const timing =
  /^(when|deadline|deadlines|due|date|day|days|next|last|latest|still|open|closed|yet|now|until|till|before|after|by|will|left|time|month|this|today|soon|early|late|start|end|ends)$/;

/** "Royalty return" is monthly and yearly. Both are shown, unless a word of the question decides. */
function sharedNames(question: TaggedQuestion, { record }: Passage): readonly string[] | undefined {
  for (const span of question.spans)
    if (span.type === 'entity' && span.value.kind === 'event' && span.value.ids.includes(record.id))
      return span.value.ids;
  return undefined;
}
