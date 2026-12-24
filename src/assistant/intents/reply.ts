// What the intents for written texts share: the glossary, the guides, the calendar and the tables.
import { oncePer } from '../../shared/once.ts';
import type {
  Context,
  Draft,
  DraftBlock,
  EntityKind,
  EntityValue,
  IntentModule,
  Score,
  Span,
  TaggedQuestion,
  Token,
} from '../contract.ts';
import { namesQuantity } from '../lexicon/roots.ts';
import { spansOf } from '../taggers/span.ts';
import { confidence } from './confidence.ts';
import { asksMeaning, asksWho, wordsOf, type Passage } from './passages.ts';
import type { TextRecord } from './texts.ts';
import { saysSomething } from './text-words.ts';

/** How well a reply fits, together with the reply. */
export interface Reply extends Score {
  draft: Draft;
}

/** An intent that works out its reply once, and takes both its score and its draft from it. */
export function replyingWith(
  priority: number,
  find: (question: TaggedQuestion, context: Context) => Reply | undefined,
): IntentModule {
  const replyTo = oncePer((question: TaggedQuestion) =>
    oncePer((context: Context) => find(question, context)),
  );
  return {
    priority,
    score: (question, context) => replyTo(question)(context) ?? null,
    run: (question, context) => replyTo(question)(context)?.draft ?? null,
  };
}

/**
 * The step for a passage that speaks of so much of the question. Undefined for too little. Words in
 * common are a sign and no proof: "what sources do you use" shares one with "data from another
 * source". So only a question that names the record is certain, and every intent that knows what
 * its words mean goes first.
 */
export const stepFor = (
  { score, record, isClear }: Passage,
  question: TaggedQuestion,
): number | undefined =>
  score >= 0.84
    ? isNameOf(question, record)
      ? confidence.certain
      : confidence.likely
    : score >= 0.62 && isClear
      ? confidence.possible
      : undefined;

const isNameOf = (question: TaggedQuestion, { kind, id }: TextRecord): boolean =>
  spansOf(question, 'entity').some(({ value }) => value.kind === kind && value.ids.includes(id));

/** The kinds that a text can be about. The name of any other record asks for that record. */
const textKinds: readonly EntityKind[] = ['term', 'guide', 'event', 'layer', 'table', 'route'];

/** A reason, or the rule that a thing rests on: "the Act puts refineries here". */
const givesReason =
  /\b(because|so|since|therefore|means that|is meant|even though|to (pay|keep|protect|cover)|(Act|law|regulations?|rules?) (puts?|lists?|counts?|treats?|requires?))\b/i;
const givesPlace = /\b(in|into|at|on|through|to) (the|an?|[A-Z])|\b(desk|portal)\b/;
const denies =
  /\b(no|not|cannot|without|never|only|unless|except|nor|neither|leaves out|left out)\b/i;

/** "Who is the minister" asks for a person, and the texts have only the office. */
const asksForName =
  /\bwho (is|was|are) (the |our |a )?(current |present |new |former )?(minister|president|chairman|chief|ceo|gceo|gmd|md|head|boss|director|governor)\b/;

/** What figures, the map and the tables are asked with. */
const kindsElsewhere: readonly EntityKind[] = ['asset', 'layer', 'block', 'table', 'route'];

/**
 * "Oil production in June", "list the pipelines", "how far": nothing in it is a matter for a text. Ask this
 * before a search, because the first search has to read every text.
 */
export function isForOthers(question: TaggedQuestion): boolean {
  const { tokens, spans } = question;
  const own = spans.filter(
    ({ type, value }) =>
      ['measure', 'period', 'operation', 'unit', 'place', 'smalltalk'].includes(type) ||
      (type === 'entity' && kindsElsewhere.includes((value as EntityValue).kind)),
  );
  const covered = new Set(own.flatMap((span) => span.tokens));
  // "Annual flaring report" is an event, although "flaring" is a measure.
  const names = spansOf(question, 'entity').filter(({ value }) => value.kind === 'event');
  for (const index of names.flatMap((span) => span.tokens)) covered.delete(index);
  return tokens.every(
    (token) =>
      covered.has(token.index) ||
      !saysSomething(token) ||
      /^(map|chart|table|ur)$/.test(token.text),
  );
}

/**
 * "Diesel exports in 2026", whether or not the site has them: a product, what is counted of it and a
 * time. The words, without the time.
 */
export function figureNamed(question: TaggedQuestion): Token[] | undefined {
  const { tokens, spans } = question;
  const periods = spansOf(question, 'period');
  const isTime = ({ index }: Token) => periods.some((span) => span.tokens.includes(index));
  const named = tokens.filter(
    (token) => (saysSomething(token) || namesQuantity(token.text)) && !isTime(token),
  );
  const isNamed = ({ index, text }: Token) =>
    namesQuantity(text) ||
    spans.some(
      ({ type, tokens: own }) => /^(measure|entity|topic)$/.test(type) && own.includes(index),
    );
  return periods.some(({ value }) => /^(month|span)$/.test(value.form)) &&
    named.some(({ text }) => namesQuantity(text)) &&
    named.every(isNamed) &&
    !tokens.some(({ text }) => asksDay.test(text)) &&
    !spansOf(question, 'question').some(({ value }) => /^(meaning|why|who|when)$/.test(value.word))
    ? named
    : undefined;
}

/**
 * "Crude oil production in June 2026 for the royalty return", "how much gas is flared by NNPC": a
 * figure is asked for, and not a day, a reason or a meaning. No text has that figure, and another
 * one that stands in a text would pass for the answer.
 */
export function asksForFigure(question: TaggedQuestion): boolean {
  const { tokens } = question;
  if (figureNamed(question)) return true;
  const names = spansOf(question, 'entity').filter(({ value }) => textKinds.includes(value.kind));
  const isInName = (own: readonly number[]) =>
    names.some(
      (name) => name.tokens.length > own.length && own.every((at) => name.tokens.includes(at)),
    );
  const isOutside = ({ index }: Token) => !names.some((name) => name.tokens.includes(index));
  const measures = spansOf(question, 'measure').filter(
    ({ value, tokens: own }) => !value.partial && !isInName(own),
  );
  if (
    !measures.length ||
    tokens.some((token) => isOutside(token) && asksDay.test(token.text)) ||
    spansOf(question, 'question').some(({ value }) => value.word === 'why') ||
    asksMeaning(question)
  )
    return false;
  const hasTime =
    spansOf(question, 'period').some(
      ({ value, tokens: own }) => value.form !== 'latest' && !isInName(own),
    ) ||
    // "Oil production 2026 mmscf": the year stands before a unit and is no period there.
    tokens.some((token) => isOutside(token) && /^(19|20)\d\d$/.test(token.text));
  // "How much gas must a producer supply" asks for a rule.
  const isRule = tokens.some(({ text }) => /^(must|may|can|should|allowed|required)$/.test(text));
  const start = tokens.findIndex(saysSomething);
  const isAmount = measures.some(({ tokens: own }) => {
    const first = Math.min(...own);
    const before = tokens
      .slice(0, first)
      .map(({ text }) => text)
      .join(' ');
    const after = tokens[Math.max(...own) + 1]?.text ?? '';
    return (
      /\bhow (much|many)$/.test(before) ||
      /\b(average|mean|highest|lowest|total|peak|maximum|minimum)$/.test(before) ||
      (first === start &&
        own.some((at) => /^(production|output|produced)$/.test(tokens[at]!.text)) &&
        /^(in|by|from|of|at|for|on|under)$/.test(after))
    );
  });
  return hasTime || (isAmount && !isRule);
}
const asksDay = /^(when|deadlines?|due|dates?|days?|late|submit|file|send)$/;

/**
 * What a text takes in of a question. Undefined when the question names something that matters and
 * that the text does not speak of: a year, a state, a company, a figure, or "not". The words that
 * stand apart, such as a date, are for the caller.
 */
export function takenIn(
  question: TaggedQuestion,
  { text: sentence, rest, near, missing, record, isOpen }: Passage,
  { lexicon }: Context,
  apart: readonly number[] = [],
): Pick<Score, 'uses' | 'words'> | undefined {
  // "Who regulates filling stations" is not answered by what a filling station is.
  const isWho = (asksWho(question) && missing.length > 0) || asksForName.test(wordsOf(question));
  if (isOpen || isWho) return undefined;
  const { tokens } = question;
  const spans = question.spans.filter(
    (span) => span.type !== 'period' || !span.tokens.some((index) => apart.includes(index)),
  );
  const inName = new Set(
    spansOf(question, 'entity')
      .filter(({ value }) => value.kind === record.kind && value.ids.includes(record.id))
      .flatMap((span) => span.tokens),
  );
  // An entry of the glossary is shown as a whole.
  const text =
    record.kind === 'term'
      ? record.parts.flatMap(({ sentences }) => sentences).join(' ')
      : `${sentence} ${rest}`;
  const isSaid = (index: number) => inName.has(index) || near.includes(index);
  // "Of" in "shares of NNPC" is neither found nor missed.
  const isAllSaid = (indexes: readonly number[]) =>
    indexes.some(isSaid) &&
    indexes.every((index) => isSaid(index) || !saysSomething(tokens[index]!));
  // "This year" is a time, although every text has the word "year" somewhere.
  const isDateSaid = (indexes: readonly number[]) =>
    indexes.every(isSaid) &&
    !indexes.some((index) => /^(this|last|next|past)$/.test(tokens[index]!.text));
  const isKnown = (index: number) => inName.has(index) || !missing.includes(index);
  const isFree = (span: Span): boolean => {
    const { type, value } = span;
    if (type === 'period' ? isDateSaid(span.tokens) : isAllSaid(span.tokens)) return true;
    const isInName = spansOf(question, 'entity').some(
      ({ tokens: name }) =>
        name.length > span.tokens.length &&
        span.tokens.every((index) => name.includes(index)) &&
        name.some(isSaid),
    );
    if (isInName) return true;
    // A name of ordinary words may be left aside. A proper name may not.
    if (type === 'entity')
      return (
        (textKinds.includes(value.kind) &&
          span.tokens.some(isKnown) &&
          // What a term means is no answer to how to get the licence for a business.
          !(record.kind === 'term' && value.kind === 'route')) ||
        (value.kind === 'body' && span.tokens.every(isKnown))
      );
    if (type === 'topic') return record.kind !== 'term' && span.tokens.every(isKnown);
    // A text about gas production says nothing about "oil production".
    if (type === 'measure') return value.partial === true || span.tokens.every(isKnown);
    if (type === 'place') return value.kind === 'country' && value.id === 'nigeria';
    if (type === 'period')
      return (
        value.form === 'latest' ||
        (value.form === 'unread' && !span.tokens.some((at) => tokens[at]?.number))
      );
    if (type === 'operation')
      return (value.name === 'list' && !value.by) || (value.name === 'share' && text.includes('%'));
    if (type === 'polarity') return denies.test(text);
    if (type !== 'question') return true;
    if (value.word === 'why') return givesReason.test(text);
    // "How much is a prospecting licence": an amount in the entry of another term is not its price.
    if (value.word === 'how-much-is' && record.kind === 'term' && !inName.size) {
      const terms = spans.filter((it) => it.type === 'entity' && it.value.kind === 'term');
      const known = new Set([span, ...terms].flatMap((it) => it.tokens));
      return !terms.length || tokens.some((it) => saysSomething(it) && !known.has(it.index));
    }
    return value.word !== 'where' || givesPlace.test(text);
  };
  if (!spans.every(isFree)) return undefined;
  /** "Chappal" is a company that no record knows, and "2019" a year that the text does not have. */
  const matters = ({ index, text: word, number, candidates }: Token) =>
    number === undefined
      ? !isKnown(index) && (!lexicon.isKnown(word) || candidates !== undefined)
      : !isSaid(index);
  if (tokens.some((token) => !apart.includes(token.index) && matters(token))) return undefined;
  return {
    // The words carry this answer, and not a span that may mean something else.
    uses: spans.filter((span) => !span.optional && span.confidence >= 0.5),
    words: tokens.filter((token) => !missing.includes(token.index)).map(({ index }) => index),
  };
}

export const textBlock = (label: string, text: string): DraftBlock => ({
  type: 'text',
  label,
  text,
});

/** What an answer from the texts, the calendar or a table is about. */
export const contentQuery = (
  entities: string[],
  operation: Draft['query']['operation'] = 'describe',
): Draft['query'] => ({ intent: 'content', operation, measures: [], periods: [], entities });

/** For an answer that takes in every word of the question. */
export const wholeQuestion = ({ tokens, spans }: TaggedQuestion) => ({
  uses: spans.filter((span) => !span.optional && span.type === 'entity'),
  words: tokens.map(({ index }) => index),
});

/** The part that answers, and then the rest of its paragraph, so that no condition is lost. */
export const blocksOf = ({ text, rest }: Passage, label: string, more: string): DraftBlock[] => [
  textBlock(label, text),
  ...(rest ? [textBlock(more, rest)] : []),
];
