// "What is due in January", "which reports are due on 31 March", "what deadlines are coming up".
import type { Context, TaggedQuestion } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { nextDates } from '../../../shared/calendar.ts';
import { formatCount, formatDate } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Entity } from '../../../shared/types.ts';
import { confidence } from '../confidence.ts';
import { textBlock } from '../../respond/blocks.ts';
import { contentQuery, type Reply } from '../reply.ts';
import { isAsking } from '../text-words.ts';
import { askedTime, comingUp, type AskedTime } from '../dates.ts';

/** With any other word the question is about something that a list of dates does not say. */
const listWords =
  /^(when|my|need|due|dates?|deadlines?|calendar|events?|coming|comes?|upcoming|next|month|submit|filed?|filings?|send|pay|returns?|levy|levies|payments?|regulatory|compliance|falls?|happens|happening|oil|gas|compan(y|ies)|petroleum|industry|sector|reports?)$/;
const listSubject = /^(due|deadlines?|calendar|events|filings|upcoming|dates)$/;

const kindsAsked: readonly (readonly [RegExp, readonly Entity.Event['kind'][]])[] = [
  [/^(levy|levies|payments?|pay)$/, ['levy']],
  [/^(reports?|returns?|filings?|file|submit|send)$/, ['filing', 'publication']],
];

export function agendaReply(question: TaggedQuestion, context: Context): Reply | undefined {
  const { data, now } = context;
  const { tokens } = question;
  const asked = askedTime(question, now);
  const isPlain = tokens.every(
    ({ index, text }) => isAsking(text) || listWords.test(text) || asked?.words.includes(index),
  );
  if (!isPlain || !tokens.some(({ text }) => listSubject.test(text))) return undefined;
  const isAhead = tokens.some(({ text }) =>
    /^(coming|upcoming|next|deadlines|calendar)$/.test(text),
  );
  const time = asked ?? (isAhead ? comingUp(now) : undefined);
  if (!time || time.to < now) return undefined;
  const from = time.from < now ? now : time.from;
  const kinds = kindsAsked.find(([words]) => tokens.some(({ text }) => words.test(text)))?.[1];
  const found = data.calendar
    .filter(({ kind }) => !kinds || kinds.includes(kind))
    .flatMap((event) =>
      nextDates(event, from, 2)
        .flatMap(({ date, endDate, lastSafeDay }) => {
          // The first day of a period, or the last one when it has begun.
          const day = endDate && date < from ? endDate : endDate ? date : lastSafeDay;
          return day >= from && day <= time.to ? [{ event, day, date, endDate }] : [];
        })
        .slice(0, 1),
    )
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  if (!found.length) return undefined;

  const events = found.map(({ event }) => event);
  const title = `${asked ? 'In the calendar for' : 'Coming up in'} ${timeText(time, now)}`;
  return {
    score: confidence.certain,
    reason: 'the question asks for the dates of the calendar in a time',
    uses: question.spans.filter((span) => !span.optional),
    words: tokens.map(({ index }) => index),
    draft: {
      kind: 'answer',
      title,
      reading: `${title}: ${formatCount(found.length, kinds ? 'matching date' : 'date')}. Today is ${formatDate(now)}.`,
      query: contentQuery(
        events.map(({ id }) => `event/${id}`),
        'list',
      ),
      blocks: [
        {
          type: 'list',
          label: title,
          items: found.map(({ event, day, date, endDate }) => ({
            text: `${formatDate(day)}: ${event.title}${remarkOn(event, day, date, endDate)}`,
            to: linkToRecord('event', event.id, context)?.to,
          })),
        },
        textBlock(
          'What is not in this list',
          'Dates that run from an event of your own, such as a sale or the end of a licence, and deadlines that this site has not recorded.',
        ),
      ],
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

const timeText = ({ from, to, isDay }: AskedTime, now: string): string =>
  isDay
    ? formatDate(from)
    : from === now
      ? `the 30 days to ${formatDate(to)}`
      : formatPeriod(from.slice(0, 7));
