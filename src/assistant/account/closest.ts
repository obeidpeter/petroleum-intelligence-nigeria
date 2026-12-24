// What a refusal can still offer: the texts of the site that come closest to the question. They are
// shown as that and never as an answer, because nobody knows what a word of the question changes.
import { byId } from '../../shared/by-id.ts';
import type { Context, Draft, DraftBlock, TaggedQuestion } from '../contract.ts';
import { sayDay } from '../intents/calendar/event-days.ts';
import { passagesFor, type Passage } from '../intents/passages.ts';
import { asksForFigure, isForOthers } from '../intents/reply.ts';
import { denying } from '../intents/text-words.ts';
import { isCondition, wordedIn } from '../intents/wording/index.ts';
import { prose } from '../respond/blocks.ts';
import { linkToRecord } from '../respond/links.ts';
import { capital } from '../respond/words.ts';
import { hasWord, spansOf, tokensOf, wordsOf } from '../taggers/span.ts';

/** With less, the words that a text shares with the question are chance. */
const enough = 0.6;
/** From here on a text counts although other texts have the same words. */
const strong = 0.7;
/** So much a text loses that lacks the number, the amount or the date that is asked for. */
const open = 0.15;

/** Words of questions about rules. Without one, "petrol" or "gas" asks for a figure. */
const ofRules =
  /^(penalt(y|ies)|fines?|fees?|costs?|pay|pays|licen[cs](e|es|ed|ing)|permits?|approvals?|allowed|laws?|legal|rules?|regulations?|act|must|may|can|should|need|needs|required?|apply|register|levy|levies|tax|taxes|royalt(y|ies)|certificates?|report|reports|return|returns)$/;
const asksAmount = /^(much|costs?|fees?|prices?|pay|pays|charges?|charged)$/;
/** "How much was", "when did": a figure or an event of the past, and no text has it. */
const isOver = /\b(was|were|did|had)\b/;

type Closest = Required<Pick<Draft, 'title' | 'blocks' | 'cites' | 'links'>>;

/** At most two texts, the closest first. Undefined when none is near enough. */
export function closestTexts(q: TaggedQuestion, ctx: Context): Closest | undefined {
  const isAboutFigures = spansOf(q, 'measure').length > 0 && !hasWord(q.tokens, ofRules);
  if (isAboutFigures || isForOthers(q) || asksForFigure(q) || isOver.test(wordsOf(q)))
    return undefined;
  const times = new Set(tokensOf(spansOf(q, 'period')));
  /** A month, a number or "not" is in many texts. */
  const saysMuch = (at: number) =>
    !times.has(at) && !q.tokens[at]!.number && !denying.has(q.tokens[at]!.text);
  const isAmount = hasWord(q.tokens, asksAmount);
  const hasSubject = spansOf(q, 'entity').some(({ value }) => value.kind === 'term');
  const isNear = (passage: Passage) => {
    const { isClear, isVague, score, near, titled, part, text, rest } = passage;
    const hasAmount = /[₦%$]/.test(`${text} ${rest}`);
    return (
      score >= (isClear ? enough : strong) &&
      !isVague &&
      near.filter(saysMuch).length > (score >= 1 ? 0 : 1) &&
      // The fee for a new outlet would pass for that of a renewal, and so would the amount in a text
      // about another subject.
      part.role !== 'fee' &&
      !(isAmount && titled.filter(saysMuch).length < (hasAmount && hasSubject ? 2 : 1)) &&
      !isCondition(passage)
    );
  };
  const rank = ({ score, isOpen }: Passage) => score - (isOpen ? open : 0);
  const [first, second] = [...passagesFor(q, ctx), ...wordedIn(q, ctx)]
    .filter(isNear)
    .sort((a, b) => rank(b) - rank(a));
  if (!first) return undefined;
  const shown = second && rank(first) - rank(second) < open ? [first, second] : [first];
  return {
    title: `No direct answer, but ${shown[1] ? 'two texts come' : 'one text comes'} close`,
    blocks: shown.flatMap((passage, at) => blocksFor(passage, q, ctx, at > 0)),
    cites: shown.flatMap(({ behind, part }) => (behind ?? part).cites),
    links: shown.flatMap(({ record: { kind, id } }) => linkToRecord(kind, id, ctx) ?? []),
  };
}

function blocksFor(
  { record, text, rest }: Passage,
  q: TaggedQuestion,
  ctx: Context,
  isShort: boolean,
): DraftBlock[] {
  const event = record.kind === 'event' ? byId(ctx.data.calendar, record.id) : undefined;
  const route = record.kind === 'route' ? byId(ctx.data.routes, record.id) : undefined;
  const wantsEnd = hasWord(q.tokens, /^(ends?|closes?|until|deadline)$/);
  const asked = { asked: undefined, wantsNext: false, wantsEnd, wantsLast: false };
  const day =
    event && sayDay(event, undefined, undefined, { now: ctx.now, words: wordsOf(q), ...asked });
  const name = route ? `${route.name}: ${record.name}` : record.name;
  return [
    prose(capital(name), text),
    ...(rest && !isShort ? [prose('More from this text', rest)] : []),
    ...(day ? [prose('When', day.text)] : []),
  ];
}
