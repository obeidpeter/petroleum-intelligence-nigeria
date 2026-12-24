// One event of the calendar: when it is next due, how many days are left, and what the date rests on.
import { wordsOf } from '../../taggers/span.ts';
import type { Context, DraftBlock, TaggedQuestion, Token } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { listOf, recordHeadline, sentencesOf, upperFirst } from '../../respond/words.ts';
import { addDays, daysBetween, nextDates } from '../../../shared/calendar.ts';
import { formatDate } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';
import { confidence } from '../confidence.ts';
import { textBlock } from '../../respond/blocks.ts';
import { contentQuery, stepFor, takenIn, type Reply } from '../reply.ts';
import { type Passage } from '../passages.ts';
import { askedTime } from '../dates.ts';
import {
  asksPenalty,
  dayText,
  inDays,
  ownDeadline,
  saysEvent,
  saysPenalty,
  sayIfInTime,
  whenText,
} from '../deadlines.ts';

/** A date that has just passed is worth a word, because the visitor may have missed it. */
const recent = 45;

const isPlan = ({ kind, certainty }: Entity.Event) =>
  certainty === 'expected' && kind === 'licensing';

/** When the event is next, as whole sentences. The first one is the answer. */
function sayWhen(
  event: Entity.Event,
  now: string,
  wantsNext: boolean,
  wantsEnd: boolean,
  /** The first day of the month that was asked for. */
  from = now,
): string {
  const [next] = nextDates(event, from);
  const [before] = nextDates(event, addDays(now, -recent));
  const isPassed = event.yearly && from === now && before && before.lastSafeDay < now;
  const passed = isPassed ? before : undefined;
  if (!next) {
    const [only] = nextDates(event, event.date ?? now);
    if (only) return `${upperFirst(whenText(event, only))}. That day has passed.`;
    return `${event.rule ?? 'The rule names no day'}. So no date is shown here.`;
  }
  if (wantsEnd && next.endDate)
    return `The last day is ${formatDate(next.endDate)}, ${inDays(daysBetween(now, next.endDate))}. The period ${next.date > now ? 'begins' : 'began'} on ${formatDate(next.date)}.${isPlan(event) ? ' These dates are planned.' : ''}`;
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

const eventNotes = (event: Entity.Event): string[] => [
  ...(event.rule ? [`${event.rule}.`] : []),
  ...(event.certainty === 'expected' && !isPlan(event)
    ? ['The calendar marks this date as not confirmed.']
    : []),
];

/** Every event with the name that the question uses, the next one first. */
export function eventReply(
  question: TaggedQuestion,
  /** Undefined when the question speaks of the events in words of its own. */
  passage: Passage | undefined,
  spokenIds: readonly string[],
  context: Context,
): Reply | undefined {
  const { data, now } = context;
  const score = passage ? stepFor(passage, question) : confidence.certain;
  const isNamed = !passage || !!sharedNames(question, passage);
  const ids = (passage && sharedNames(question, passage)) ?? spokenIds;
  const named = data.calendar.filter(({ id }) => ids.includes(id));
  const events = named
    .map((event) => ({ event, day: nextDates(event, now)[0]?.lastSafeDay ?? '9999' }))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .map(({ event }) => event);
  const [first] = events;
  const asked = askedTime(question, now);
  const taken =
    score && (passage ? takenIn(question, passage, context, asked?.words) : { words: [] });
  const { tokens } = question;
  // "The 2027 licensing round" is not the round of 2026.
  const year = /^20\d\d/.exec(first?.title ?? '')?.[0];
  const isOtherYear = tokens.some(
    ({ index, text }) =>
      /^20\d\d$/.test(text) && text !== year && passage?.titled.includes(index + 1),
  );
  // What lies behind is not in the calendar.
  const isPast = !!passage && /^when (was|were|did)\b/.test(wordsOf(question));
  /** "How do I change the name on my licence" asks for no date, so words in common are chance. */
  const isAboutTime = tokens.some(({ text }) => timing.test(text));
  if (!first || !taken || isPast || (year && isOtherYear)) return undefined;
  /** "How long does a licence last": a date that has the word "licence" in it is no length. */
  const isLength = /\bhow long .*\b(lasts?|valid)\b/.test(wordsOf(question));
  if ((!isAboutTime || isLength) && !isNamed) return undefined;
  const wantsNext = tokens.some(({ text }) => text === 'next');
  const wantsEnd = tokens.some(({ text }) =>
    /^(due|deadline|last|latest|by|ends?|closes?|closing|until|till)$/.test(text),
  );
  /** "When does a licence end", "at what time": the text says it, and the date is another one. */
  const verb = tokens.find(
    ({ index, text }) =>
      /^(ends?|expires?|lapses?|starts?|begins?)$/.test(text) && !passage?.titled.includes(index),
  );
  const wantsTime = tokens.some(({ index, text }) => text === 'time' && isWhat(tokens[index - 1]));
  const spoken = passage?.record.parts[0]?.sentences.find((text) =>
    wantsTime
      ? /\b[ap]\.m\./.test(text)
      : verb && dayInText.test(text) && text.includes(verb.text.replace(/s$/, '')),
  );
  const isPenalty = asksPenalty.test(wordsOf(question));
  const penaltyIn = ({ text }: Entity.Event) =>
    sentencesOf(text).find((sentence) => saysPenalty.test(sentence));
  if (isPenalty && !events.every(penaltyIn)) return undefined;
  const wantsWho =
    tokens[0]?.text === 'who' || tokens.some(({ text }) => /^(who|whom)$/.test(text));

  const blocksFor = (event: Entity.Event): DraftBlock[] => {
    const own = ownDeadline(event, wordsOf(question), asked, now);
    const isOpen = own && !own.day && /accounting|licence|sale/.test(event.rule ?? '');
    const main = own?.day
      ? `Due by ${formatDate(own.day)}${own.day < now ? '. That day has passed' : `, ${inDays(daysBetween(now, own.day))}`}.`
      : (!own && asked?.isDay && sayIfInTime(event, asked.from)) ||
        sayWhen(
          event,
          now,
          wantsNext,
          wantsEnd,
          own || !asked || asked.from < now ? now : asked.from,
        );
    const when = [...(isOpen ? [] : [main]), ...eventNotes(event)].join(' ');
    const who = `${event.appliesTo}.`.replace(/\.\.$/, '.');
    const [label, ...lines] = [
      ...(isPenalty ? [['', penaltyIn(event)!] as const] : []),
      ...(events.length < 2 && spoken && !own ? [['', spoken] as const] : []),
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
    reason: `${events.length} of the calendar`,
    // A month that the reply passes over is left out of the answer, and stops it.
    uses: question.spans.filter(
      ({ type, optional, tokens: own }) =>
        !optional && (type !== 'period' || !passage || own.some((at) => asked?.words.includes(at))),
    ),
    words: [
      ...taken.words!,
      ...(asked?.words ?? []),
      ...tokens
        .filter(({ text }) => timing.test(text) || ((!passage || asked) && saysEvent(text)))
        .map(({ index }) => index),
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

/** Words that ask about a date. */
const timing =
  /^(when|deadline|deadlines|due|date|day|days|next|last|latest|still|open|yet|now|until|till|before|after|by|will|left|time|month|this|today|soon|early|late|start|end|ends)$/;

/** "Royalty return" is monthly and yearly. Both are shown, unless a word of the question decides. */
function sharedNames(question: TaggedQuestion, { record }: Passage): readonly string[] | undefined {
  for (const span of question.spans)
    if (span.type === 'entity' && span.value.kind === 'event' && span.value.ids.includes(record.id))
      return span.value.ids;
  return undefined;
}
