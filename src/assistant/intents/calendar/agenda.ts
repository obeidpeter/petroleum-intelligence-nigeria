// "What is due in January", "which reports are due on 31 March", "what deadlines are coming up".
import type { Context, DraftBlock, TaggedQuestion } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { nextDates } from '../../../shared/calendar.ts';
import { daysBetween } from '../../../shared/format.ts';
import { formatCount, formatDate } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';
import { unique } from '../../../shared/unique.ts';
import { certain } from '../confidence.ts';
import { prose } from '../../respond/blocks.ts';
import { contentQuery, type Reply } from '../reply.ts';
import { isAsking } from '../text-words.ts';
import { anyMonth, comingUp, type AskedTime } from '../dates.ts';
import { rangeAsked } from '../time-range.ts';
import { indexesOf, hasWord, namesOfKind, wordsOf } from '../../taggers/span.ts';

/** With any other word the question is about something that a list of dates does not say. */
const listWords =
  /^(when|must|my|need|i|we|you|have|has|had|due|dates?|deadlines?|calendar|events?|coming|comes?|come|up|upcoming|next|month|submit|filed?|filings?|send|sent|pay|paid|returns?|levy|levies|payments?|regulatory|compliance|falls?|fell|happens|happening|oil|gas|compan(y|ies)|petroleum|industry|sector|reports?|there|before|by|until|if|run|own|be|was|were|licen[cs]es?|permits?|holders?|for)$/;
const listSubject =
  /^(due|deadlines?|calendar|events|filings|upcoming|dates|file|filed|submit|send|report)$/;

const kindsAsked: readonly (readonly [RegExp, readonly Entity.Event['kind'][]])[] = [
  [/^(levy|levies|payments?|pay|paid)$/, ['levy']],
  [/^(reports?|returns?|filings?)$/, ['filing', 'publication']],
  // What somebody has to send is no step of a regulator.
  [/^(file|filed|submit|send|sent|must)$/, ['filing', 'levy']],
];

/** Who asks, by the words for a business, and what the calendar writes for those that it is for. */
const audiences: readonly (readonly [words: RegExp, own: RegExp, name: string])[] = [
  [
    /^(stations?|outlets?|retail(ers?)?)$/,
    /^(?!Wholesale).*(downstream licen|Holders of NMDPRA|Midstream and downstream)/,
    'holders of NMDPRA licences',
  ],
  [
    /^(nmdpra|depots?|downstream|midstream|marketers?|wholesale(rs?)?|terminals?|plants?|refiner(y|ies))$/,
    /downstream licen|Holders of NMDPRA|Midstream|Wholesale/,
    'midstream and downstream companies',
  ],
  [
    /^(nuprc|upstream|operators?|lessees?|producers?|leases?|fields?)$/,
    /[Ll]essees|^Operators|upstream|^Settlors/,
    'upstream companies',
  ],
];

/** "The levy for March": it is due in another month than the one it is for. */
const isForMonth = new RegExp(
  `\\b(levy|return|report) (for|of|on) (the )?(month of )?(${anyMonth.toLowerCase()})\\b`,
);

/** A monthly deadline is named once in a longer time, and not for each month. */
const isLong = ({ from, to }: AskedTime) => daysBetween(from, to) > 62;

export function agendaReply(q: TaggedQuestion, ctx: Context): Reply | undefined {
  const { data, now } = ctx;
  const { tokens } = q;
  const asked = rangeAsked(q, now);
  const audience = audiences.find(([words]) => hasWord(tokens, words));
  const yearly = /\b(each|every|per) year\b|\byearly\b|\bannual(ly)?\b/.test(wordsOf(q));
  const isPlain = tokens.every(
    ({ index, text }) =>
      isAsking(text) ||
      listWords.test(text) ||
      asked?.words.includes(index) ||
      audience?.[0].test(text) ||
      (audience && /^(filling|petrol|fuel)$/.test(text)) ||
      (yearly && /^(each|every|per|year|yearly|annual|annually)$/.test(text)),
  );
  if (!isPlain || !hasWord(tokens, listSubject) || isForMonth.test(wordsOf(q))) return undefined;
  if (yearly)
    return audience && !asked && !namesOfKind(q, 'event').length
      ? yearlyReply(q, audience, ctx)
      : undefined;
  const isAhead = hasWord(tokens, /^(coming|upcoming|next|deadlines?|calendar)$/);
  const time = asked ?? (isAhead ? { ...comingUp(now), label: '' } : undefined);
  if (!time) return undefined;
  const isPast = time.to < now;
  // "What was due" goes back to the start of the time, and "what is due" starts today.
  const wantsAll = isPast || hasWord(tokens, /^(was|were|had|fell)$/);
  const from = time.from < now && !wantsAll ? now : time.from;
  const kinds = kindsAsked.find(([words]) => hasWord(tokens, words))?.[1];
  const found = data.calendar
    .filter(
      ({ kind, appliesTo = '' }) =>
        (!kinds || kinds.includes(kind)) && (!audience || audience[1].test(appliesTo)),
    )
    .flatMap((event) =>
      nextDates(event, from, 14)
        .flatMap(({ date, endDate, lastSafeDay }) => {
          // The first day of a period, or the last one when it has begun.
          const day = endDate && date < from ? endDate : endDate ? date : lastSafeDay;
          return day >= from && day <= time.to ? [{ event, day, date, endDate }] : [];
        })
        .slice(0, event.monthly && isLong(time) ? 1 : undefined),
    )
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));

  const events = unique(found.map(({ event }) => event));
  const title = `${asked ? 'In the calendar for' : 'Coming up in'} ${asked ? time.label : `the 30 days to ${formatDate(time.to)}`}${audience ? `, for ${audience[2]}` : ''}`;
  const isMonthly = (event: Entity.Event) => !!event.monthly && isLong(time);
  const items = found.map(({ event, day, date, endDate }) => ({
    text: isMonthly(event)
      ? `Every month from ${formatDate(day)} on: ${event.title}${remarkOn(event, day, date, endDate)}`
      : `${formatDate(day)}: ${event.title}${remarkOn(event, day, date, endDate)}`,
    to: linkToRecord('event', event.id, ctx)?.to,
  }));
  const [next] = data.calendar
    .flatMap((event) => nextDates(event, now).map((day) => ({ event, day: day.lastSafeDay })))
    .sort((a, b) => (a.day < b.day ? -1 : 1));
  return replyWith(q, {
    title: items.length ? title : `Nothing ${title.replace(/^In/, 'in')}`,
    reading: `${title}: ${formatCount(found.length, kinds ? 'matching date' : 'date')}. Today is ${formatDate(now)}.`,
    events: events.length || !next ? events : [next.event],
    blocks: [
      items.length
        ? { type: 'list', label: title, items }
        : prose(
            'Next in the calendar',
            next ? `${formatDate(next.day)}: ${next.event.title}.` : 'No later date is known here.',
          ),
      prose(
        'What is not in this list',
        'Dates that run from an event of your own, such as a sale or the end of a licence, and deadlines that this site has not recorded.',
      ),
    ],
  });
}

/** "What must a filling station file each year": the days that come round, for one kind of holder. */
function yearlyReply(
  q: TaggedQuestion,
  [, own, name]: (typeof audiences)[number],
  ctx: Context,
): Reply | undefined {
  const { data, now } = ctx;
  const found = data.calendar
    .filter(
      ({ appliesTo = '', monthly, date, rule = '' }) =>
        own.test(appliesTo) && !monthly && (!date || /each|every/.test(rule)) && !/bulk/.test(rule),
    )
    .map((event) => ({ event, day: nextDates(event, now)[0]?.lastSafeDay }))
    .sort((a, b) => ((a.day ?? '9') < (b.day ?? '9') ? -1 : 1));
  if (!found.length) return undefined;
  const title = `Every year, for ${name}: ${formatCount(found.length, 'date')}`;
  return replyWith(q, {
    title,
    reading: `Yearly entries of the calendar for ${name}. Today is ${formatDate(now)}.`,
    events: found.map(({ event }) => event),
    blocks: [
      {
        type: 'list',
        label: title,
        items: found.map(({ event, day }) => ({
          text: `${day ? `Next by ${formatDate(day)}` : 'No clear day'}: ${event.title}. For: ${event.appliesTo}`,
          to: linkToRecord('event', event.id, ctx)?.to,
        })),
      },
      prose(
        'What is not in this list',
        'Monthly returns, training and tests, and deadlines that this site has not recorded.',
      ),
    ],
  });
}

function replyWith(
  q: TaggedQuestion,
  {
    title,
    reading,
    events,
    blocks,
  }: { title: string; reading: string; events: readonly Entity.Event[]; blocks: DraftBlock[] },
): Reply {
  return {
    score: certain,
    reason: 'the question asks for the dates of the calendar in a time',
    uses: q.spans.filter((span) => !span.optional && span.type !== 'period'),
    words: indexesOf(q.tokens),
    draft: {
      kind: 'answer',
      title,
      reading,
      query: contentQuery(
        events.map(({ id }) => `event/${id}`),
        'list',
      ),
      blocks,
      cites: events.flatMap(({ cites }) => cites),
      links: [{ label: 'See the calendar', to: 'calendar' }],
    },
  };
}

function remarkOn(
  { deadline, certainty, kind }: Entity.Event,
  day: string,
  date: string,
  endDate: string | undefined,
): string {
  const remarks = [
    ...(endDate ? [day === date ? `until ${formatDate(endDate)}` : 'the last day'] : []),
    ...(deadline === 'before' ? [`the last safe day, before ${formatDate(date)}`] : []),
    ...(certainty === 'expected' ? [kind === 'licensing' ? 'planned' : 'not confirmed'] : []),
  ];
  return remarks.length ? ` (${remarks.join('; ')})` : '';
}
