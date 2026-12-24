// The day of a deadline, and whether another day is in time for it. Some rules run from a date of the
// visitor: "at least 30 days before the licence ends", "by the 21st of the month after the sale".
import { nextDates, type EventDate } from '../../shared/calendar.ts';
import { addDays } from '../../shared/freshness.ts';
import { daysBetween } from '../../shared/format.ts';
import { formatDate } from '../../shared/format.ts';
import type { Entity } from '../../shared/types.ts';
import { spansOf, wordsOf } from '../taggers/span.ts';
import { smallWords } from '../lexicon/words.ts';
import type { TaggedQuestion } from '../contract.ts';
import { anyMonth, askedTime, type AskedTime, yearOfReturn } from './dates.ts';
import { monthsAfter } from './own-days.ts';

const numbers = ['one', 'two', 'three', 'four', 'five', 'six'];

export const inDays = (days: number): string =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;

/** "14 January 2027", "2 February 2027 to 15 April 2027". */
export const dayText = ({ date, endDate }: EventDate): string =>
  endDate ? `${formatDate(date)} to ${formatDate(endDate)}` : formatDate(date);

/** "by 14 January 2027", "before 1 February 2027, so 31 January 2027 is the last safe day". */
export function whenText({ deadline }: Entity.Event, day: EventDate): string {
  if (deadline !== 'before') return `${deadline} ${dayText(day)}`;
  return `before ${formatDate(day.date)}, so the last safe day is ${formatDate(day.lastSafeDay)}`;
}

/** Events by what people say of them, where no name of theirs stands in one piece. */
const spokenOf: readonly (readonly [RegExp, readonly string[]])[] = [
  [/\b(levy|levies)\b/, ['levy-authority-fund', 'levy-gas-infrastructure-fund']],
  [/\bbulk sales?\b/, ['bulk-sale-report']],
  [/\bspill (or release )?(contingency )?plans?\b/, ['spill-contingency-plan']],
  [
    /\bbids?\b(?! round).*\b(close|due|deadline|in by|(have|need) to be in|must be in|in$)|\b(submit|send|deadline|due|last day) .*\bbids?\b(?! round)/,
    ['licensing-round-2026-bid-submission'],
  ],
  [/\bregist\w+ .*\bround\b|\bround .*\bregist/, ['licensing-round-2026-registration-closes']],
  [
    /^(?!.*\bregist).*\bround (is )?still open\b/,
    ['licensing-round-2026-registration-closes', 'licensing-round-2026-bid-submission'],
  ],
  [
    /\bround regulations\b.*\b(apply|force|valid|lapse|expire)\b/,
    ['licensing-round-regulations-lapse'],
  ],
  [
    /\bnmdpra (yearly|annual) report\b|\b(yearly|annual) report (to|for|of|at) (the )?nmdpra\b/,
    ['nmdpra-annual-report'],
  ],
  [
    /\bnuprc (yearly|annual) report\b|\b(yearly|annual) report (to|for|of|at) (the )?nuprc\b/,
    ['nuprc-annual-report'],
  ],
  // The day of issue decides when a licence ends, and that of a new company when it files first.
  [
    new RegExp(
      `^(?!.*\\b(lease|prospecting|exploration|mining|nuprc|driving|passport)\\b).*\\b(licen[cs]es?|permits?)\\b.*\\b(issued|granted|dated|obtained|received|renewed|got)\\b.*\\b(${anyMonth.toLowerCase()})\\b`,
    ),
    ['nmdpra-licence-renewal'],
  ],
  [
    /\b(incorporated|formed|founded|established|set up|registered)\b.*\b(accounts|tax)\b/,
    ['audited-accounts-tax-return'],
  ],
  [/\bcontracts awarded\b/, ['nigerian-content-procurement-report']],
  [/\bcontracts planned\b/, ['nigerian-content-contract-list']],
  [
    /^(?!.*\b(lease|prospecting|exploration|mining|nuprc|driving|passport)\b).*\b(licen[cs]es?|permit)\b.*\brenew(al|ing)?\b/,
    ['nmdpra-licence-renewal'],
  ],
];
/** A question for a day: how long until it, or whether another one is in time. */
const asksDate =
  /\b(when|deadline|due|last day|too late|late|in time|on time|still|by what date|when|last|over|(run|runs) out|ends?|expires?|how (long|many days|much time) .*(until|till|before|to|left)|days left)\b/;
/** What it costs to be late. */
export const asksPenalty = /\b(what (go )?happens?|penalt(y|ies)|fined?|sanctions?|punishment)\b/;
export const saysPenalty = /\bcosts (a further|₦)|\bpenalt|\bfine\b/;
const asksIfInTime = /^(can|could|may|is it|am|if|do) /;
/** Another day in the life of a thing. */
const isOtherDay =
  /\b(introduced|created|began|started|start|announced|won|winners?|changed)\b|\bhow (much|many) (?!time|days)|\bwhen did\b/;

/** "Annual royalty return for October production", with no other word: its day is what is missing. */
const returnFor = new RegExp(
  `^(the |my |our )?(\\w+ ){1,4}(returns?|reports?|levy|logs|statement) (for|of|on) (the )?(month of )?(${anyMonth.toLowerCase()})( 20\\d\\d)?( production| sales)?$`,
);

export const isReturnFor = (q: TaggedQuestion): boolean => returnFor.test(wordsOf(q));

/** The events that a question for a day is about. */
export function eventsSpokenOf(q: TaggedQuestion, now: string): readonly string[] {
  const words = wordsOf(q);
  const asked = askedTime(q, now);
  const isAsked =
    asksDate.test(words) ||
    returnFor.test(words) ||
    asksPenalty.test(words) ||
    (asked && asksIfInTime.test(words));
  if (!isAsked || isOtherDay.test(words) || /\b20(?!26)\d\d (\w+ )?round\b/.test(words)) return [];
  const named = spansOf(q, 'entity').flatMap(({ value }) =>
    value.kind === 'event' ? value.ids : [],
  );
  const found = spokenOf.flatMap(([way, ids]) => (way.test(words) ? ids : []));
  if (named.length && !named.some((id) => found.includes(id)))
    return asked || yearOfReturn(words) ? named : [];
  return found.length || !returnFor.test(words) ? found : named;
}

/** The words that say which event is meant, or what is done for it. */
export const saysEvent = (text: string): boolean =>
  /^(if|long|am|happens|penalt(y|ies)|fined?|payment|submit|send|file|pay|made?|sold|sales?|expires?|apply|report|hold|accounting|financial|year|period|books|(start|begin|end)(s|ed)?)$/.test(
    text,
  ) ||
  smallWords.has(text) ||
  (text.length > 2 && spokenOf.some(([way]) => way.source.includes(text.slice(0, 5))));

const opening = /\b(start(s|ed|ing)?|begins?|began|beginning)\b/;
const closing =
  /\b(end(s|ed|ing)?|expir(es?|ed|y|ing|ation)|lapses?|run(s|ning)? out|valid (to|till|until))\b/;
const licence = /\b(licen[cs]es?|permits?|leases?)\b/;
const accounts =
  /\b((accounting|financial|fiscal|tax|business|our|my) (year|period)|year end|books)\b/;

/**
 * The date of the question is the end of a licence, the start of an accounting period or the month of
 * a sale, and not the day on which something is sent. `day` is the deadline that follows from it, if
 * the rule says so. Undefined for any other date.
 */
export function ownDeadline(
  event: Entity.Event,
  words: string,
  asked: AskedTime | undefined,
  now: string,
): { day?: string } | undefined {
  const { rule = '' } = event;
  // "Contracts awarded in the fourth quarter" are due in the first one.
  const quarter = /\b(first|second|third|fourth|q[1-4])\b( quarter)?/.exec(words)?.[1];
  if (quarter && /each quarter/.test(rule)) {
    const number =
      Number(quarter[1]) || ['first', 'second', 'third', 'fourth'].indexOf(quarter) + 1;
    const month = (number * 3 + (/before/.test(rule) ? 8 : 0)) % 12;
    const day = nextDates(event, now, 5).find(({ date }) => Number(date.slice(5, 7)) === month + 1);
    return day && { day: day.date };
  }
  if (!asked) return undefined;
  const from = [licence, accounts].find((it) => it.test(words.replace(/\b(renew|apply).*/, '')));
  const [, count = '', unit, side, , point = ''] =
    /(\w+) (day|month)s? (before|of) (.*?)(start|end|sale)/.exec(rule) ?? [];
  const size = numbers.indexOf(count) + 1 || Number(count);
  const isSale = /\b(sold|sales?|sell)\b/.test(words);
  if (isSale && point === 'sale') return asked.isDay ? { day: addDays(asked.from, size) } : {};
  const isEnd = closing.test(words);
  if (!from || !(isEnd || opening.test(words))) return undefined;
  if (!size || !from.test(rule.replace(/a period/, 'our period'))) return {};
  if (side === 'before') return isEnd ? { day: addDays(asked.to, -size) } : {};
  if (!isEnd && point === 'end') return {};
  // The next period begins on the day after the last one.
  const first = isEnd ? addDays(asked.to, 1) : asked.from;
  return { day: addDays(unit === 'month' ? monthsAfter(first, size) : addDays(first, size), -1) };
}

/** Whether a day is in time: "Can I send it on the 15th?" */
export function sayIfInTime(event: Entity.Event, day: string): string | undefined {
  const before = nextDates(event, addDays(day, -370), 14).findLast((it) => it.lastSafeDay < day);
  const [after] = nextDates(event, day);
  const said = formatDate(day);
  const isLate =
    before &&
    (!after || daysBetween(before.lastSafeDay, day) < daysBetween(day, after.lastSafeDay));
  if (isLate)
    return after
      ? `${said} is too late: it is due ${whenText(event, before)}. The next one is due ${whenText(event, after)}.`
      : `${said} is too late: the last day is ${formatDate(before.lastSafeDay)}.`;
  if (after?.endDate && day < after.date)
    return `${said} is too early. The time is ${dayText(after)}.`;
  return after && `${said} is in time: it is due ${whenText(event, after)}.`;
}
