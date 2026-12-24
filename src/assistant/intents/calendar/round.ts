// How far the licensing round has come on the day of the question: whether it is over, what comes
// next, and whether somebody can still join. The guide was written before the days that it names,
// so the calendar decides.
import type { Context, TaggedQuestion } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { capital } from '../../respond/words.ts';
import { prose } from '../../respond/blocks.ts';
import { wordsOf } from '../../taggers/span.ts';
import { daysBetween, formatDate } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';
import { certain } from '../confidence.ts';
import { inDays } from '../deadlines.ts';
import { contentQuery, wholeQuestion, type Reply } from '../reply.ts';
import { isAsking } from '../text-words.ts';

const names =
  /\b(licen[cs]ing|bid(ding)?|licen[cs]e|block) (rounds?|process|exercise)\b|\b(20\d\d|this|next|last|current|latest|new|the|a) rounds?\b|\brounds?$/;
const joins =
  /\b(join|apply|regist(er|ration)|participate|take part|enter|sign up|get in|come in|be part)\b|\bnew (applicants|bidders|companies|applications|entrants)\b|\bappl(y|ications?)\b|\bbid for\b/;
const stillOpen =
  /\b(still|yet|too late|late|now|any ?more|time (left )?to|time left|how long|accept(ed|s|ing)?|open|closed)\b/;
const isOver =
  /\b(over|ended|ends?|finish(ed)?|finished|conclude[ds]?|concluded|completed?|done|closed|closes?|on(going)?|running|on going|begun|started|start(s)?|open)\b/;
const stage =
  /\b(state|status|stage|phase|progress|update|latest|news|far|comes? next|next (step|stage|phase)|happens? next|happening|going on|now|stand(s|ing)?|today)\b/;
const nextRound =
  /\b(next|another|new|future|following|upcoming|20\d\d) (\w+ ){0,2}round\b|\bround after\b/;
const winners =
  /\b(who (won|has won|are the winners|is the winner|got)|winners?|winning (bidders?|companies))\b/;

/** What a round is asked about in passing, and what another reply knows. */
const elsewhere =
  /\b(how (much|many)|fees?|costs?|bonus(es)?|guarantee|funding|requirements?|documents?|rules|regulations|who can|foreign|nigerian|extend(ed)?|change[ds]?|terms|terrain|deep|shallow|onshore|frontier|when (is|are|does|do|will|did|was) (the )?(registration|bids?|bidding|qualified|winners?|results?|commercial|technical)|time does|date|days|deadline|timetable|results?|time (is|does))\b/;

const words =
  /^(licen[cs]ing|licen[cs]es?|bids?|bidding|bidders?|rounds?|process|exercise|blocks?|oil|gas|nuprc|nigeria|ended|over|finished|concluded|completed?|done|closed?|closes|open|ongoing|running|state|status|stage|phase|progress|update|latest|news|far|next|step|come|comes|happens?|happening|going|now|stand|standing|today|still|yet|late|too|time|left|join|apply|register|participate|part|take|enter|new|applicants?|bidders|compan(y|ies)|applications?|accept(ed|ing)?|another|future|following|upcoming|current|this|year|won|winners?|winning|got|announce[ds]?|named?|names|they|when|start(s|ed)?|begun|end|ends|already|anymore|more|for|possible|registration|submit|my|we|one|has|have|been|did|awarded|results?|who|are|were|was|is|there|will|be|did|do|does|cancel(l?ed)?|postponed?|suspended|stopped|gone|how|long|after|i|gotten|closing)$/;

export function roundReply(q: TaggedQuestion, ctx: Context): Reply | undefined {
  const { data, now } = ctx;
  const text = wordsOf(q);
  const year = data.blocks[0]?.round;
  const steps = data.calendar
    .filter(({ id, date }) => date && id.startsWith(`licensing-round-${year}-`))
    .sort((a, b) => (a.date! < b.date! ? -1 : 1));
  const last = steps.at(-1);
  // Registration has a day on which it opens and one on which it closes.
  const closes = steps.filter(({ task }) => task === 'apply').at(-1);
  if (!year || !closes || !last) return undefined;
  const isJoining = joins.test(text) && stillOpen.test(text) && /\b(blocks?|round)\b/.test(text);
  if ((!names.test(text) && !isJoining) || elsewhere.test(text)) return undefined;
  const isKnown = q.tokens.every(
    ({ text: word }) => words.test(word) || isAsking(word) || /^20\d\d$/.test(word),
  );
  if (!isKnown) return undefined;

  const years: string[] = text.match(/\b20\d\d\b/g) ?? [];
  const isOther = years.some((it) => it !== year);
  const isAfter = /\bafter\b/.test(text);
  const asksNext = nextRound.test(text) && (!years.includes(year) || isAfter);
  // The round before has a section of its own.
  if (isOther && !asksNext) return undefined;
  if (isOther && years.some((it) => it < year)) return undefined;

  const isOverdue = ({ date, endDate = date }: Entity.Event) => endDate! < now;
  const next = steps.find((step) => !isOverdue(step));
  const isOpen = !isOverdue(closes);
  const nameOf = ({ title }: Entity.Event) => title.replace(/^[^:]*: /, '');
  const closing = `Registration ${isOpen ? 'closes' : 'closed'} on ${formatDate(closes.date!)}`;
  const ending = `the last step in its timetable was planned for ${formatDate(last.date!)}`;
  const timeOf = ({ date, endDate }: Entity.Event) =>
    `${formatDate(date!)}${endDate ? ` to ${formatDate(endDate)}` : ''}`;
  const isUnderWay = !!next && next.date! <= now && next !== closes;
  const after = isUnderWay ? steps[steps.indexOf(next) + 1] : undefined;
  const nextStep = next
    ? `${isUnderWay ? 'Under way' : 'Next'}: ${nameOf(next)}, ${timeOf(next)}${after ? `. Then: ${nameOf(after)}, ${timeOf(after)}` : ''}`
    : '';

  const isYesNo = /^(is|are|has|have|did|does|do|can|could|may|will|am)$/.test(
    q.tokens[0]?.text ?? '',
  );
  /** "Is it too late", "has it closed": yes means that the time is over. */
  const asksEnd =
    /\b(too late|over|ended|ends?|finish(ed)?|concluded?|completed?|done|closed?|closes)\b/;
  const verdict = (isRunning: boolean): string =>
    !isYesNo ? '' : isRunning === asksEnd.test(text) ? 'No' : 'Yes';
  const say = (): string | undefined => {
    if (asksNext)
      return isOpen && !isOther && !isAfter
        ? undefined
        : `No round after the one of ${year} is on this site`;
    if (/\b(cancel(l?ed)?|postponed?|suspended|stopped)\b/.test(text))
      return isYesNo && !/^(can|could|may|will)\b/.test(text)
        ? `This site has no news of that. ${nextStep || capital(ending)}`
        : undefined;
    if (winners.test(text))
      return next
        ? `No winners yet: they are to be named on ${formatDate(last.date!)}`
        : `The winners of the ${year} round are not on this site`;
    if (isJoining || (joins.test(text) && isYesNo)) {
      const answer = verdict(isOpen);
      return `${answer && `${answer}. `}${closing}, ${isOpen ? inDays(daysBetween(now, closes.date!)) : 'and later applications are rejected'}`;
    }
    if (/^when\b/.test(text))
      return /\b(ends?|over|finish(ed)?|concluded?|completed?)\b/.test(text)
        ? `${capital(nameOf(last))}: the last step, ${next ? 'planned' : 'was planned'} for ${formatDate(last.date!)}`
        : undefined;
    if (isYesNo && isOver.test(text))
      return next
        ? `${verdict(true)}. ${nextStep}`
        : `${verdict(false)}, by its timetable: the last step was planned for ${formatDate(last.date!)}`;
    if (stage.test(text) || isOver.test(text))
      return next ? nextStep : `The ${year} round should be over: ${ending}`;
    return undefined;
  };
  const title = say();
  if (!title) return undefined;
  const lineOf = (step: Entity.Event) =>
    `${timeOf(step)}: ${nameOf(step)}${isOverdue(step) ? ' (has passed)' : step.date! <= now && step !== closes ? ' (under way)' : ''}`;
  const more = next
    ? title.includes(nextStep) || (next === closes && title.includes(closing))
      ? ''
      : ` ${nextStep}.`
    : `${title.includes(ending) || title.includes('last step') ? '' : ` ${capital(ending)}.`} This site has no later news of the round.`;
  return {
    score: certain,
    reason: `the question is about the state of the ${year} licensing round`,
    ...wholeQuestion(q),
    draft: {
      kind: asksNext && (isOther || isAfter) ? 'not_covered' : 'answer',
      title: capital(title),
      reading: `${year} licensing round, by the calendar of this site. Today is ${formatDate(now)}.`,
      query: contentQuery([
        ...new Set([`event/${(isJoining || asksNext ? closes : (next ?? last)).id}`]),
      ]),
      blocks: [
        prose('Answer', `${capital(title)}.${more}`),
        {
          type: 'list',
          label: `The steps of the ${year} round`,
          items: steps.map((step) => ({ text: lineOf(step) })),
        },
        prose(
          'What can change',
          'NUPRC can change the timetable. Check its portal before you act.',
        ),
      ],
      cites: steps.flatMap(({ cites }) => cites),
      links: [
        linkToRecord('guide', 'licensing-round-timetable', ctx),
        { label: 'See the calendar', to: 'calendar' },
      ].flatMap((it) => it ?? []),
    },
  };
}
