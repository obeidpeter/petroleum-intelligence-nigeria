// A message can ask for two things: "What was oil production in June, and who is the minister?" An
// intent that answers one of them uses this to name the other as not answered.
import type { Block, Draft, Question, TaggedQuestion, Token } from '../contract.ts';
import { prose } from '../respond/blocks.ts';
import { listOf } from '../respond/words.ts';
import { namesQuantity } from '../lexicon/roots.ts';
import { surfaceOf, hasWord } from '../taggers/span.ts';
import { pointsAtPart } from './asides.ts';

const joins = /^(and|also|then|plus|but)$/;
const partStart =
  /^(what|how|who|whose|which|where|when|why|is|are|was|were|can|could|do|does|did|will|should|show|give|print|tell|list|compare|explain|export)$/;

/** "Print restricted.json" is one sentence. */
const fileEndings = /^(json|csv|xlsx?|pdf|docx?|txt|md|ts|js|html?)$/;

/** The parts of a message that can be questions of their own, each as its words. */
export function partsOf({ tokens }: Question): Token[][] {
  const parts: Token[][] = [];
  tokens.forEach((token, index) => {
    const isJoin = joins.test(token.text);
    const next = tokens.slice(index, index + 4).find(({ text }) => !joins.test(text));
    const isNew =
      /[;?!]/.test(token.gap) ||
      (token.gap.includes('.') && !fileEndings.test(token.text)) ||
      ((isJoin || token.gap.includes(',')) && partStart.test(next?.text ?? ''));
    const part = parts.at(-1);
    // In "and also print" the part has started with the first word.
    const hasStarted = part?.every(({ text }) => joins.test(text));
    if (!part || (isNew && !hasStarted)) parts.push([token]);
    else part.push(token);
  });
  return parts;
}

/** The words of a part as they were written, without the word that joins it to the one before. */
const surfaceIn = (q: Question, part: readonly Token[]): string =>
  surfaceOf(q, part.slice(part.findIndex(({ text }) => !joins.test(text))));

/**
 * A message with several questions, as the first one and those after it. Undefined when a part is
 * no question of its own: "in Rivers, what was" and "only crude oil" and "which company" say more
 * about the other part, and it must not be answered without them.
 */
export function firstOf(q: Question): { first: string; others: string[] } | undefined {
  const [first, ...others] = partsOf(q);
  const isQuestion = (part: Token[]) => {
    const [word, ...rest] = part.filter(({ text }) => !joins.test(text));
    return partStart.test(word?.text ?? '') && rest.length > 1;
  };
  return first && isQuestion(first) && others.length && others.every(isQuestion)
    ? { first: surfaceIn(q, first), others: others.map((part) => surfaceIn(q, part)) }
    : undefined;
}

/** What a sentence must not have in it to be left aside: it could say which figure is meant. */
const narrowing = /^(period|unit|operation|polarity)$/;
const limiting =
  /^(without|only|just|except|excluding|including|instead|ignore|forget|not|net|gross|if|when|as|unless|suppose|supposing|assuming|given|because|since)$/;
/** "By contractor" and "before tax" are no sentences, and limit the question after them. */
const verbs =
  /^(is|are|am|was|were|has|have|had|need|want|wan|wants|said|says|heard|read|lost|got|gets?|told|asked|cheated|live|work|works|run|runs|own|owns|study|serve|serving|everywhere|queues?|scarce)$/;
const scolding = /^(nonsense|rubbish|useless|stupid|fools?|foolish|idiots?|mumu|dumb|yeye)$/;
const wishing = /^(happy|merry|blessed|prosperous|sorry|hello|hi|dear)$/;
/** The state where somebody lives says nothing about what is asked after it. */
const ofOneself = /^(i|we|my|our)$/;
/** "I need it for Bonny" says which place is meant. "I own a station in Kaduna" does not. */
const needing = /^(needs?|needed|wants?|wanted|it|that|this)$/;
/** "My supervisor asked me to find how much …": the question starts without a full stop. */
const asksFor =
  /\b(asked|told|sent|want(s|ed)?|need(s|ed)?|like|trying|here) ((me|us|you) )?to (find|know|get|check|ask|confirm|see|learn)( out)?( about)?$/;

/** The words before the last question, and the question. */
function lastQuestion(q: TaggedQuestion): readonly [Token[], Token[]] | undefined {
  const { tokens } = q;
  const at = tokens.findLastIndex(
    ({ text }, index) =>
      /^(how|what|which|when|where|who)$/.test(text) &&
      asksFor.test(
        tokens
          .slice(Math.max(0, index - 6), index)
          .map((token) => token.text)
          .join(' '),
      ),
  );
  // "This is useless, how much …", "my brother works offshore, how many …".
  const comma = tokens.findLastIndex(
    ({ text, gap }, index) =>
      (gap.includes(',') || tokens[index - 1]?.text === 'but') &&
      /^(how|what|which|when|where|who|is|are|was|were|did|does)$/.test(text) &&
      (hasWord(tokens.slice(0, index), ofOneself) ||
        hasWord(tokens.slice(0, index), scolding) ||
        wishing.test(tokens[0]!.text)),
  );
  const cut = at > 0 ? at : comma;
  if (cut > 0) return [tokens.slice(0, cut), tokens.slice(cut)];
  const parts = partsOf(q);
  const last = parts.pop();
  const [first] = last ?? [];
  return last && first && /[.!]/.test(first.gap) && partStart.test(first.text)
    ? [parts.flat(), last]
    : undefined;
}

/** After "I have a jetty", a question with one of these is about the jetty. */
const ofBusiness =
  /^(licen[cs]es?|permits?|approvals?|fees?|lev(y|ies)|certificates?|registration|renew(al)?|requirements?|documents?|penalt(y|ies)|fines?|rules?|inspections?|insurance|tax(es)?)$/;

/**
 * "Fuel is scarce here. How many days of petrol are in stock?" as what is said and what is asked.
 * Undefined when the question leans on what was said, or that could narrow it down.
 */
export function afterStatement(
  q: TaggedQuestion,
): { said: string; question: string; isOnBusiness: boolean } | undefined {
  const [before = [], last = []] = lastQuestion(q) ?? [];
  const spans = q.spans.filter(({ tokens }) => before.some(({ index }) => tokens.includes(index)));
  const isOwn = hasWord(before, ofOneself);
  const isHome = isOwn && !hasWord(before, needing);
  const isNow = (own: readonly number[]) =>
    own.every((at) =>
      /^(today|now|currently|this|morning|week|happy|merry|new|year|month)$/.test(
        q.tokens[at]!.text,
      ),
    );
  // "We" are the visitors only when they have spoken of themselves.
  const leans =
    hasWord(last, /^(it|its|that|this|they|them|their|one|those|there|then)$/) ||
    (isOwn && hasWord(last, ofOneself));
  return before.length &&
    last.length &&
    !leans &&
    (hasWord(before, verbs) || hasWord(before, scolding) || wishing.test(before[0]!.text)) &&
    !before.some(({ number, text }) => number !== undefined || limiting.test(text)) &&
    !pointsAtPart(before) &&
    !spans.some(
      ({ type, value, optional, tokens }) =>
        (narrowing.test(type) && !optional && !isNow(tokens)) ||
        (type === 'place' && !(isHome && /^(state|town)$/.test(value.kind))) ||
        (type === 'entity' && /^(body|asset|block)$/.test(value.kind)),
    )
    ? {
        said: surfaceIn(q, before),
        question: surfaceIn(q, last),
        isOnBusiness:
          spans.some(({ type, value }) => type === 'entity' && value.kind === 'route') ||
          (hasWord(last, ofBusiness) &&
            spans.some(({ type }) => type === 'entity' || type === 'topic')),
      }
    : undefined;
}

/** With these the two halves of a sentence are about each other. */
const relating =
  /^(both|compared?|versus|difference|differ|than|ratio|share|percent|percentage|minus|less|plus|total|sum|average|between|each|by|respectively|same|or|not|without|except|excluding|change|growth)$/;

/**
 * "Price of oil in october, price of petrol too", "crude exports and crude production in october":
 * the two halves around each "and" or comma, as questions of their own. A time that one half has is
 * offered for the other: "gas flared and gas reserves in 2025".
 */
export function halvesOf(q: TaggedQuestion): { own: string; dated?: string; other: string }[] {
  const { tokens } = q;
  // Each half is read as a question of its own, so a long message would take too long.
  if (tokens.length > 24 || hasWord(tokens, relating)) return [];
  const spansIn = (part: readonly Token[], type: string) =>
    q.spans.filter(
      (span) => span.type === type && part.some(({ index }) => span.tokens.includes(index)),
    );
  /** "And in July by Shell", "in Ogun State, …": words that may be about both halves. */
  const limitsBoth = (part: readonly Token[]) =>
    /^(in|for|from|under|with|at|by|on|to|of|as|per|within|among|if|when)$/.test(
      part[0]?.text ?? '',
    ) ||
    (!partStart.test(part[0]?.text ?? '') &&
      (spansIn(part, 'place').length > 0 ||
        spansIn(part, 'entity').some(
          (span) => span.type === 'entity' && span.value.kind === 'body',
        )));
  const timeIn = (part: readonly Token[]) => {
    const [time, ...more] = spansIn(part, 'period');
    if (!time || more.length) return undefined;
    const before = tokens[time.start - 1];
    const from = before && /^(in|for|on|during)$/.test(before.text) ? time.start - 1 : time.start;
    return surfaceOf(q, tokens.slice(from, time.end));
  };
  const cuts = tokens.filter(
    ({ index, text, gap }) =>
      index > 0 &&
      (joins.test(text) || gap.includes(',')) &&
      // "Oil and gas fields" are one thing.
      !(tokens[index - 1]?.text === 'oil' && tokens[index + 1]?.text === 'gas'),
  );
  return cuts.slice(0, 3).flatMap(({ index }) => {
    const left = tokens.slice(0, index);
    const rest = tokens.slice(index);
    const right = rest.slice(rest.findIndex(({ text }) => !joins.test(text)));
    while (/^(too|also|well|as|please)$/.test(right.at(-1)?.text ?? '')) right.pop();
    // "No, defined" is no second question.
    const isWord = (part: readonly Token[]) =>
      part.length < 2 && !['measure', 'topic', 'entity'].some((type) => spansIn(part, type).length);
    if ([left, right].some((part) => limitsBoth(part) || isWord(part))) return [];
    const make = (own: readonly Token[], other: readonly Token[]) => {
      // In "oil and gas revenue" the last word is about both products.
      if (!own.some(({ text }) => namesQuantity(text) || text === 'many')) return [];
      const time = spansIn(own, 'period').length ? undefined : timeIn(other);
      const text = surfaceOf(q, own);
      return [
        { own: text, ...(time ? { dated: `${text} ${time}` } : {}), other: surfaceOf(q, other) },
      ];
    };
    return [...make(left, right), ...make(right, left)];
  });
}

/** Says which questions of a message a reply leaves out. `answered` has the words it is about. */
export function notAnswered(
  q: TaggedQuestion,
  answered: ReadonlySet<number>,
): NonNullable<Draft['blocks']> {
  const others = partsOf(q)
    .filter((part) => !part.some(({ index }) => answered.has(index)))
    // "How come?" and "I need it for school" are no questions of their own.
    .filter((part) =>
      q.spans.some(
        ({ type, tokens }) =>
          ['measure', 'entity', 'topic'].includes(type) &&
          part.some(({ index }) => tokens.includes(index)),
      ),
    )
    .map((part) => surfaceIn(q, part));
  return others.length ? [leftOut(others)] : [];
}

/** For a second question in which nothing is known: "Is that a lot?" */
export const notRead = (questions: readonly string[]): Block =>
  prose(
    'Not answered here',
    `${listOf(questions.map((text) => `"${text}"`))}. The assistant did not understand this part.`,
  );

export const leftOut = (questions: readonly string[]): Block =>
  prose(
    'Not answered here',
    `${listOf(questions.map((text) => `"${text}"`))}. Ask ${questions.length > 1 ? 'each of these' : 'this'} on its own.`,
  );
