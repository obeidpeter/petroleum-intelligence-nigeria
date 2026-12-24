// Remarks beside a question: who asks, what the answer is for, how much of a hurry it is. "How many
// rigs were active in March? Asking for a friend." They do not say what is asked, so the question is
// read without them, and the reply names what it left aside.
//
// A remark needs a sign, such as "my editor needs" or "for a report", and every word of it has to be
// ordinary. A name, a number, a place, a time that has passed or a word of the trade could say which
// figure is meant. With one of these the words stay in the question and stop the answer.
import type { Context, Question, TaggedQuestion, Token } from '../contract.ts';
import {
  operationWords,
  politeWords,
  quantityWords,
  smallWords,
  statusWords,
  timeWords,
} from '../lexicon/words.ts';
import { surfaceOf } from '../taggers/span.ts';

const either = (...lines: string[]): string => lines.join(' ').replaceAll(' ', '|');
const wordsIn = (tokens: readonly Token[]): string => tokens.map(({ text }) => text).join(' ');

/** What people make with an answer, and the occasions on which they speak of it. */
const things = either(
  'report reports project projects thesis dissertation research assignment homework coursework',
  'presentation study paper papers article articles essay blog post newsletter bulletin magazine',
  'newspaper story column editorial broadcast podcast video book chapter briefing brief memo note',
  'notes letter email statement submission proposal pitch spreadsheet poster leaflet campaign',
  'petition meeting hearing seminar lecture conference training panel debate interview exam exams',
  'test quiz speech talk slide slides deck argument bet discussion deadline course class',
);
/** Where they do so. "Gas for a school" is about the school, so these alone are no sign. */
const places = either(
  'work school university college office newsroom library church mosque club board committee',
);
const people = either(
  'boss bosses manager director editor friend friends colleague colleagues teacher teachers',
  'lecturer professor supervisor student students pupils children kids son daughter brother sister',
  'uncle aunt father mother dad mum wife husband family team union association members readers',
  'listeners viewers audience parents neighbour neighbours cousin nephew niece',
);
const doing = either(
  'need needs needed want wants wanted write writes writing prepare prepares preparing work works',
  'working',
  'studying teach teaches teaching argue argues arguing debating discussing compile compiling',
  'researching making doing asking asks asked wondering checking presenting finishing updating',
  'drafting editing waiting keeps',
);
const feelings = either(
  'curious confused worried interested surprised angry tired busy stuck excited nervous',
);
const hurry = either('urgent urgently hurry asap fast');
/** Words that somebody who has these is speaking of a task, and not of a business. */
const having = 'have|has|had|having|got';
const persons = 'i|we|he|she|they|it|this|someone|somebody';

const whole = [
  // "My editor needs it for tomorrow's paper", "we are arguing in the office", "I have an exam"
  new RegExp(
    `^(${persons}|(my|our|his|her|their) (\\w+ ){0,2}(${people}|${places})) (\\w+ )*?((${doing}|${feelings}|${hurry})\\b|(${having}) ((a|an|the|some|my|our) )?(\\w+ ){0,2}(${things})\\b)`,
  ),
  // "Asking for a friend", "need it for a board paper", "writing an essay", "for my report"
  new RegExp(
    `^(just |only |i )?(${doing}|for|in) (.* )?(${things}|${places}|${people}|${hurry}|it)\\b`,
  ),
  new RegExp(`^(\\w+ ){0,3}(${hurry})\\b`),
  // "It's for my thesis"
  new RegExp(
    `^(it|this|that|these) (is|are) (all |just )?for ((a|an|the|my|our) )?(\\w+ ){0,2}(${things}|${people}|${places})\\b`,
  ),
  // "I'm a student", and no trade: a driver who asks for a licence asks for one of a driver
  new RegExp(
    `^(i|we) (am|are) ((just|only|also) )?((a|an|the|all) )?(\\w+ ){0,2}(${people}|journalists?|reporters?|bloggers?|columnists?|writers?|researchers?|scholars?|analysts?|economists?)\\b`,
  ),
  // "Quick question for my thesis"
  new RegExp(
    `^(just )?((a|an|one) )?((quick|small|simple|short|last) )?(one|question|check|request|favou?r) (for|from) (my|our|a|an) (\\w+ ){0,2}(${things}|${people})\\b`,
  ),
  /^(sorry|apologies) (to|for) (bother|disturb|trouble)(ing)?( you)?( again)?$/,
];
/** A greeting says nothing either, but it is no remark on its own. */
const greeting =
  /^(good (morning|afternoon|evening|day)|merry christmas|happy new year)( (all|everyone|team))?$/;

const reason = `(because|since|as|cos|coz|cause) (${persons}|my|our) (.* )?(${doing}|${things}|${people}|${feelings})\\b.*`;
const use =
  'put|use|include|quote|cite|add|show|share|present|mention|write|prepare|finish|complete|settle|win|prove|tell|send|convince|explain|impress|teach|answer';
/** What may stand behind a question without a comma. */
const behind = [
  `(for|in) (a|an|my|our|some|this|his|her|their) (\\w+ ){0,3}(${things})\\b.*`,
  `for (the|school|work|class|tomorrow|today) ?(\\w+ ){0,3}(${things})\\b.*`,
  `(just )?(to|so (that )?(i|we) can) (${use}) (.* )?(${things}|${people}|it|this|that|them)\\b.*`,
  reason,
  `(asking|needed|need it|want it) .*`,
].map((pattern) => new RegExp(`^${pattern}$`));
/** "Check it for our union": only after a request, or the union is the one that uses the diesel. */
const forPeople = new RegExp(`^for (my|our) (\\w+ ){0,2}(${people}|${places})$`);
const request =
  /\b(tell|give|show|check|find|get|need|want|send|explain|help|know|provide|share|looking)\b/;

/** Days on which something is due. They say nothing about the month of a figure. */
const soon =
  /^(today|tonight|tomorrow|now|soon|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|morning|afternoon|evening|hours?|minutes?|end|day|week|next|this)$/;
/** Words that limit a question, wherever they stand. */
const limiting =
  /^(without|only|except|excluding|including|instead|ignore|forget|not|no|nor|net|gross|if|when|where|which|unless|suppose|supposing|assuming|given|both|each)$/;
/** With these the visitor says what the question is about, and no remark can be that. */
const pointing =
  /\b(mean|means|meant|((question|ask|asks|asking|asked|talk|talking|speaking|enquiring) (is |was )?(about|on)))\b/;
/**
 * Words of the trade that no tagger takes. The first ones say which part of a figure is meant, and
 * the others which business is.
 */
const parts =
  /^(offshore|onshore|deepwater|deep|shallow|inland|marginal|illegal|illegally|stolen|theft|retail|wholesale|refined|raw|sweet|sour|heavy|light|blend|grade|sector|region|zone|fields?|wells?|parts?|portion|half|rest|remainder|other|others)$/;
const business =
  /^(plants?|sites?|company|companies|business|shops?|stations?|depots?|trucks?|tanks?|licen[cs]es?|permits?|fees?|fines?|late)$/;

/**
 * Whether these words name the part of a figure that is asked for: "I want the stolen part", "my
 * question is about Rivers State". A question after them must not be answered without them. "My
 * brother works offshore" does not.
 */
export const pointsAtPart = (tokens: readonly Token[]): boolean =>
  pointing.test(wordsIn(tokens)) ||
  tokens.some(
    ({ text }, at) => parts.test(text) && !/^(works?|working)$/.test(tokens[at - 1]?.text ?? ''),
  );
/** Ordinary words of up to three letters. A longer one is known to the lexicon. */
const short = new Set(
  either(
    'all app ask bad bet big boy by dad due end fun get got had has her him his job joy kid law lot',
    'man mum new off old one our out own put sad say see she sir son try tv use way who win yet',
    'phd msc bsc nysc ngo',
  ).split('|'),
);

/** The parts of a message between its commas, full stops and dashes. */
function segmentsOf(tokens: readonly Token[]): Token[][] {
  const segments: Token[][] = [];
  for (const token of tokens) {
    const last = segments.at(-1);
    if (last && !/[.,;:?!()–—]|-{2}|^-$/.test(token.gap)) last.push(token);
    else segments.push([token]);
  }
  return segments;
}

/** Whether none of these words can say which figure, record or rule is meant. */
function areOrdinary(tokens: readonly Token[], q: TaggedQuestion, { lexicon }: Context): boolean {
  const isListed = (text: string) =>
    new RegExp(`^(${things}|${places}|${people}|${doing}|${feelings}|${hurry})$`).test(text);
  return tokens.every(({ index, text, number, candidates }) => {
    if (number !== undefined || candidates || limiting.test(text)) return false;
    if (parts.test(text) || business.test(text)) return false;
    if (soon.test(text) || isListed(text)) return true;
    const isTaken = q.spans.some(({ tokens: own, optional }) => !optional && own.includes(index));
    if (
      isTaken ||
      [timeWords, operationWords, statusWords, quantityWords].some((it) => it.has(text))
    )
      return false;
    return smallWords.has(text) || politeWords.has(text) || short.has(text)
      ? true
      : text.length > 3 && lexicon.isKnown(text);
  });
}

/** The place in a question from which on it only says what the answer is for. */
function startOfPurpose(tokens: readonly Token[], areFree: (own: readonly Token[]) => boolean) {
  for (let at = 2; at < tokens.length - 1; at++) {
    const rest = tokens.slice(at);
    const words = wordsIn(rest);
    const isPurpose =
      behind.some((pattern) => pattern.test(words)) ||
      (forPeople.test(words) && request.test(wordsIn(tokens.slice(0, at))));
    if (isPurpose && areFree(rest)) return at;
  }
  return tokens.length;
}

/**
 * The question without the remarks before and after it, and these. `isInside` says that one of them
 * was cut off within a sentence, where it can be meant otherwise: "a fee for a late report".
 * Undefined when there are no remarks, and when the question speaks of what one says: "My boss has a
 * report. Who wrote it?"
 */
export function withoutAsides(
  q: TaggedQuestion,
  ctx: Context,
): { question: string; said: string[]; isInside: boolean } | undefined {
  const segments = segmentsOf(q.tokens);
  // Every pattern looks at every part.
  if (q.tokens.length > 80) return undefined;
  const areFree = (own: readonly Token[]) => areOrdinary(own, q, ctx);
  const isRemark = (own: readonly Token[]) =>
    whole.some((pattern) => pattern.test(wordsIn(own))) &&
    !pointing.test(wordsIn(own)) &&
    areFree(own);
  const isGreeting = (own: readonly Token[]) =>
    greeting.test(wordsIn(own)) || own.every(({ text }) => politeWords.has(text));
  const isBeside = (own: readonly Token[]) => isGreeting(own) || isRemark(own);
  let [from, to] = [0, segments.length];
  while (from < to && isBeside(segments[from]!)) from++;
  while (to > from && isBeside(segments[to - 1]!)) to--;
  const inner = segments.slice(from, to).flat();
  const asked = inner.slice(0, startOfPurpose(inner, areFree));
  const before = segments.slice(0, from).flat();
  const after = q.tokens.slice(before.length + asked.length);
  const leans = before.length && asked.some(({ text }) => /^(it|its|they|them|their)$/.test(text));
  const isOnlyGreeting = !segments.some(isRemark) && asked.length === inner.length;
  if (asked.length < 2 || isOnlyGreeting || leans) return undefined;
  return {
    question: wholeSurface(q, asked),
    said: [before, after].filter((own) => own.length).map((own) => surfaceOf(q, own)),
    isInside: asked.length < inner.length,
  };
}

/** The words as they were written, with the question mark behind them. */
const wholeSurface = (q: Question, tokens: readonly Token[]): string => {
  const next = q.tokens[(tokens.at(-1)?.index ?? 0) + 1];
  return `${surfaceOf(q, tokens)}${next?.gap.includes('?') || (!next && q.original.trimEnd().endsWith('?')) ? '?' : ''}`;
};
