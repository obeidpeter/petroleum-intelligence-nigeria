// One event of the calendar: when it is next due, how many days are left, and what the date rests on.
import { wordsOf, indexesOf, hasWord, spansOf, tokensOf } from '../../taggers/span.ts';
import type { Context, DraftBlock, TaggedQuestion, Token } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { listOf, recordHeadline, sentencesOf } from '../../respond/words.ts';
import { nextDates } from '../../../shared/calendar.ts';
import { formatDate } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';
import { unique } from '../../../shared/unique.ts';
import { certain } from '../confidence.ts';
import { prose } from '../../respond/blocks.ts';
import { contentQuery, stepFor, takenIn, type Reply } from '../reply.ts';
import { type Passage } from '../passages.ts';
import { numberIn } from '../../taggers/numbers.ts';
import { askedTime, dayInText, timesNamed } from '../dates.ts';
import { ownDay, saysOwnDay } from '../own-days.ts';
import { asksPenalty, ownDeadline, saysEvent, saysPenalty } from '../deadlines.ts';
import { firstLine, sayDay } from './event-days.ts';

/**
 * A task of a licensing round has a day on which it opens and a day on which it closes. "When does
 * registration open?" asks for the first one, and "is registration still open?" for the last one.
 * The end of a licence and the application to renew it are two events as well.
 */
function stepAskedFor(event: Entity.Event, words: string, { data }: Context): Entity.Event {
  const { round, task, title, guide = [] } = event;
  if (task === 'renew' && /\brenew/.test(words) && !/\brenew/.test(title))
    return (
      data.calendar.find(
        (it) =>
          it.task === task &&
          /\brenew/.test(it.title) &&
          it.guide?.some((section) => guide.includes(section)),
      ) ?? event
    );
  const wantsFirst = /^when\b.*\b(opens?|starts?|begins?)\b/.test(words);
  const wantsLast = /\b(still|closed|over)\b|\bopen$/.test(words);
  if (!round || !task || !(wantsFirst || wantsLast)) return event;
  const steps = data.calendar
    .filter((it) => it.round === round && it.task === task)
    .sort((a, b) => ((a.date ?? '') < (b.date ?? '') ? -1 : 1));
  return steps.at(wantsFirst ? 0 : -1) ?? event;
}

/** Every event with the name that the question uses, the next one first. */
export function eventReply(
  q: TaggedQuestion,
  /** Undefined when the question speaks of the events in words of its own. */
  passage: Passage | undefined,
  spokenIds: readonly string[],
  ctx: Context,
): Reply | undefined {
  const { data, now } = ctx;
  const score = passage ? stepFor(passage, q) : certain;
  const isNamed = !passage || !!sharedNames(q, passage);
  const ids = (passage && sharedNames(q, passage)) ?? spokenIds;
  const words = wordsOf(q);
  const found = data.calendar.filter(({ id }) => ids.includes(id));
  const events = unique(found.map((event) => stepAskedFor(event, words, ctx)))
    .map((event) => ({ event, day: nextDates(event, now)[0]?.lastSafeDay ?? '9999' }))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .map(({ event }) => event);
  const [first] = events;
  const asked = askedTime(q, now);
  const dayWords = [asked, ...timesNamed(q, now)].flatMap((time) => time?.words ?? []);
  const taken = score && (passage ? takenIn(q, passage, ctx, asked?.words) : { words: [] });
  const { tokens } = q;
  // "The 2027 licensing round" is not the round of 2026.
  const year = /^20\d\d/.exec(first?.title ?? '')?.[0];
  const isOtherYear = tokens.some(
    ({ index, text }) =>
      /^20\d\d$/.test(text) && text !== year && passage?.titled.includes(index + 1),
  );
  // What lies behind is not in the calendar.
  const wantsLast =
    /\b(was|were)\b.*\b(last|previous|most recent)\b|\blast (one )?due\b|\b(last|previous) (one|deadline)\b/.test(
      words,
    );
  const isPast = !!passage && /^when (was|were|did)\b/.test(words) && !(wantsLast && isNamed);
  /** "How do I change the name on my licence" asks for no date, so words in common are chance. */
  const isAboutTime = hasWord(tokens, timing);
  if (!first || !taken || isPast || (year && isOtherYear)) return undefined;
  /** "How long does a licence last": a date that has the word "licence" in it is no length. */
  const isLength = /\bhow long .*\b(lasts?|valid)\b/.test(words);
  if ((!isAboutTime || isLength) && !isNamed) return undefined;
  const wantsNext = tokens.some(({ text }) => text === 'next');
  const wantsEnd =
    /\bbe in$/.test(words) ||
    hasWord(tokens, /^(due|deadline|last|latest|by|ends?|closes?|closing|until|till)$/);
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
  const isPenalty = asksPenalty.test(words);
  /** "When must I renew, and is there a penalty": the day first. */
  const daysLate = isPenalty
    ? /\b(\w+) days? (late|after|behind|past|overdue)\b/.exec(words)
    : null;
  const late = daysLate && (Number(daysLate[1]) || numberIn({ text: daysLate[1]! }) || 0);
  const isBoth = isPenalty && !late && /\b(when|what (date|day)|deadline)\b/.test(words);
  const penaltyIn = ({ text }: Entity.Event) =>
    sentencesOf(text).find((sentence) => saysPenalty.test(sentence));
  if (isPenalty && !events.every(penaltyIn)) return undefined;
  const wantsWho = tokens[0]?.text === 'who' || hasWord(tokens, /^(who|whom)$/);

  const said = new Map(
    events.map((event) => {
      const own = ownDay(event, q, now);
      const ruled = own ? undefined : ownDeadline(event, words, asked, now);
      const day = sayDay(event, own, ruled, { now, words, asked, wantsNext, wantsEnd, wantsLast });
      return [event.id, { ...day, isOwn: !!own, isPlain: !own && !ruled }];
    }),
  );
  const blocksFor = (event: Entity.Event): DraftBlock[] => {
    const { text: when, isPlain } = said.get(event.id)!;
    const who = `${event.appliesTo}.`.replace(/\.\.$/, '.');
    const [label, ...lines] = [
      ...(isPenalty && !isBoth
        ? [
            [
              '',
              [late && sumFor(penaltyIn(event)!, late), penaltyIn(event)].filter(Boolean).join(' '),
            ] as const,
          ]
        : []),
      ...(events.length < 2 && spoken && isPlain ? [['', spoken] as const] : []),
      ...(wantsWho
        ? [['Who it applies to', who] as const, ['When', when] as const]
        : [['When', when] as const, ['Who it applies to', who] as const]),
      ...(isBoth ? [['If it is late', penaltyIn(event)!] as const] : []),
      ['What it is about', event.text] as const,
    ];
    return [prose(event.title, label![1]), ...lines.map(([name, text]) => prose(name, text))];
  };
  /** The first line has the day too, where the question asks for no other thing. */
  const isOwn = [...said.values()].some((it) => it.isOwn);
  const isOther = (isPenalty && !isBoth) || wantsWho || (spoken !== undefined && !isOwn);
  const lines = events.map(({ id, title }) => ({ title, day: isOther ? undefined : said.get(id) }));
  const titles = events.map(({ title }) => title);
  // "The annual report for 2026": the year that the deadline was worked out for.
  const yearWords = isOwn ? tokensOf(spansOf(q, 'period')) : [];
  return {
    score,
    reason: `${events.length} of the calendar`,
    // A month that the reply passes over is left out of the answer, and stops it.
    uses: q.spans.filter(
      ({ type, optional, tokens: at }) =>
        !optional &&
        (type !== 'period' ||
          !passage ||
          at.some((one) => [...dayWords, ...yearWords].includes(one))),
    ),
    words: [
      ...taken.words!,
      ...dayWords,
      ...yearWords,
      ...indexesOf(tokens.filter(({ text }) => isOwn && saysOwnDay(text))),
      // "10 days late", and the penalty itself.
      ...indexesOf(
        tokens.filter(
          ({ text }) =>
            late &&
            (text === daysLate?.[1] ||
              /^(days?|late|behind|past|overdue|penalt(y|ies)|fines?)$/.test(text)),
        ),
      ),
      ...indexesOf(
        tokens.filter(({ text }) => timing.test(text) || ((!passage || asked) && saysEvent(text))),
      ),
    ],
    loose: true,
    draft: {
      kind: 'answer',
      title: firstLine(lines),
      reading: `${recordHeadline(listOf(titles), events.length > 1 ? 'calendar events' : 'calendar event')}. Today is ${formatDate(now)}.`,
      query: contentQuery(events.map(({ id }) => `event/${id}`)),
      blocks: events.flatMap(blocksFor),
      cites: events.flatMap(({ cites }) => cites),
      links: events.flatMap(({ id }) => linkToRecord('event', id, ctx) ?? []).slice(0, 1),
    },
  };
}

/** "₦10,000,000 on the first day and ₦2,000,000 for each further day", for five days. */
function sumFor(penalty: string, days: number): string | undefined {
  const [, sign = '', first = '', own, each = ''] =
    /(₦|US\$)([\d,]+) on the first day and (₦|US\$)([\d,]+) for each further day/.exec(penalty) ??
    [];
  if (days < 1 || !sign || sign !== own) return undefined;
  const amount = (text: string) => Number(text.replaceAll(',', ''));
  const sum = amount(first) + (days - 1) * amount(each);
  return `${days} ${days === 1 ? 'day' : 'days'} late: ${sign}${sum.toLocaleString('en-GB')}.`;
}

const isWhat = (token?: Token) => /^(what|which)$/.test(token?.text ?? '');

/** Words that ask about a date. */
const timing =
  /^(when|long|deadline|deadlines|due|date|day|days|next|last|latest|still|open|closed|yet|now|until|till|before|after|by|will|left|time|month|this|today|soon|early|late|start|end|ends)$/;

/** "Royalty return" is monthly and yearly. Both are shown, unless a word of the question decides. */
function sharedNames(q: TaggedQuestion, { record }: Passage): readonly string[] | undefined {
  for (const span of q.spans)
    if (span.type === 'entity' && span.value.kind === 'event' && span.value.ids.includes(record.id))
      return span.value.ids;
  return undefined;
}
