// Finds the subjects that the site has nothing on, from data/topics/: "how much be fuel now", "who
// owns OML 40". A subject is found by its names in the data and by the ways to ask in subjects.ts.
//
// It gives way to everything that the site does have: a measure or a table with the same words, and
// a glossary term when the question asks what it means. So a subject goes by itself once the data
// covers it.
import type { Entity, SiteData } from '../../../shared/types.ts';
import type { Context, Question, Span, Tagger } from '../../contract.ts';
import { mayMatch } from '../../lexicon/anchors.ts';
import { spanOf, indexesOf } from '../span.ts';
import { formless, readSentences, type Sentence } from './reading.ts';
import { elsewhere, subjects } from './subjects.ts';

/** Subjects that are about what happens where the visitor is. */
const atHand: ReadonlySet<string> = new Set(['emergency', 'local-supply']);

const subjectOfSpan = ({ value }: Span): readonly string[] => ('ids' in value ? value.ids : []);

const topicTag: Tagger = {
  words: ['expensive', 'thieves', 'congested', 'congestion', 'swallow', 'swallowed', 'drank'],

  tag(q, ctx) {
    const names = namesFor(q, ctx, 'topic');
    const terms = namesFor(q, ctx, 'term');
    return readSentences(q, ctx).flatMap((sentence) =>
      findIn(sentence, names, ctx)
        .filter(({ tokens }) => !asksForMeaning(sentence, subjectOf(q, tokens), terms))
        .map(({ id, tokens }) => spanOf(q, 'topic', tokens, { ids: [id] }, { transparent: true })),
    );
  },

  settle(own, { type, value, tokens }, q) {
    const isSame = subjectOf(q, own.tokens).every((token) => tokens.includes(token));
    const kind = type === 'entity' && value.kind;
    // What is lacking or on fire here is no question for a national figure.
    if (type === 'measure' && subjectOfSpan(own).every((id) => atHand.has(id))) return 'own';
    if (kind === 'table' || (type === 'measure' && value.ids.length === 1 && !value.partial))
      return isSame ? 'rival' : undefined;
    // "How much crude oil was stolen" is not answered by what crude theft means.
    return kind === 'term' && !isSame ? 'own' : undefined;
  },
};
export default topicTag;

/** Words that ask about a subject without saying more about it. "How much is" asks for a price. */
const forTopic = /^(how|much|many|do|does|did|the|a|an|of|nigerian?|explain)$/;
const subjectOf = (q: Question, tokens: readonly number[]) =>
  tokens.filter((token) => !forTopic.test(q.tokens[token]?.text ?? ''));

interface Named {
  id: string;
  tokens: readonly number[];
}

const namesFor = (q: Question, { lexicon }: Context, kind: 'topic' | 'term'): Named[] =>
  lexicon.find(q, [kind]).flatMap(({ start, end, entries }) =>
    entries.map(({ id }) => ({
      id,
      tokens: indexesOf(q.tokens.slice(start, end)),
    })),
  );

/**
 * The notation of subjects.ts as a regular expression. A mark may stand between two words, and
 * neighbours belong together: "crude oil", "Rivers and Delta".
 */
function toRegExp(words: string): RegExp {
  const one = words
    .replace(/<\w+>|\\\w|(?<![a-z])[a-z]{4,}(?![a-z*[])/g, (word) =>
      /^[<\\]/.test(word) ? word : formless(word),
    )
    .replace(/([a-z])\*/g, '$1\\S*')
    .replace(/\((?!\?)/g, '(?:')
    .replace(/_(\d) /g, '(?:\\S+ ){0,$1}')
    .replaceAll(' ', ' (?:<\\w+> )?');
  return new RegExp(`(?<= )(?:${one})(?: (?:and |or )?(?:${one}))*(?= )`, 'g');
}

const rules = subjects.map(({ ways, not, always, ...rest }, at) => {
  const others = [not, always ? undefined : elsewhere].filter((words) => words);
  return {
    ...rest,
    // Of two entries, the names of the subject are for the last one.
    hasNames: !subjects.some(({ id }, other) => other > at && id === rest.id),
    ways: ways.map((way) => way.split(' & ').map(toRegExp)),
    not: others.length ? toRegExp(others.join('|')) : undefined,
  };
});

function findIn(sentence: Sentence, names: readonly Named[], { data }: Context): Named[] {
  const known = new Map(data.topics.map((topic) => [topic.id, topic]));
  const inSentence = new Set(sentence.tokens.flat());
  const named = names.filter(({ tokens }) => inSentence.has(tokens[0] as number));
  const found: Named[] = [];
  const isFree = (tokens: readonly number[]) =>
    !found.some((other) => other.tokens.some((it) => tokens.includes(it)));
  for (const { id, ways, not, last, exceptMonths, hasNames } of rules) {
    const topic = known.get(id);
    if (!topic || (last && found.length)) continue;
    let tokens: readonly number[] | undefined;
    for (const parts of ways) {
      const own = tokens ? undefined : matchOf(parts, sentence);
      if (own && isFree(own)) tokens = own;
    }
    if (hasNames) tokens ??= named.find((name) => name.id === id && isFree(name.tokens))?.tokens;
    // A pattern costs most when it runs for the first time, so this one waits until it is needed.
    if (!tokens || (not && sentence.text.search(not) >= 0)) continue;
    const isExample = examplesFor(topic, data).some(({ example = '' }) =>
      hasMonth(example, sentence.text),
    );
    if (!(exceptMonths && isExample)) found.push({ id, tokens });
  }
  // A subject without an entry in subjects.ts has only its names.
  for (const name of named)
    if (!rules.some(({ id }) => id === name.id) && isFree(name.tokens)) found.push(name);
  return found;
}

/** The terms that a subject leads to, whose example has the one month that the site covers. */
export const examplesFor = ({ nearest }: Entity.Topic, { glossary }: SiteData): Entity.Term[] =>
  glossary.filter(
    ({ id, example }) => example && nearest.some(({ to }) => to === `glossary/${id}`),
  );

/** Whether an example is about the month that the text asks about, "November 2026". */
const hasMonth = (example: string, text: string) =>
  [...example.matchAll(/([A-Z][a-z]{2})[a-z]* (20\d\d)/g)].some(([, month, year]) =>
    new RegExp(` ${month}\\w* <month> (?:${year}|(?!\\d))`, 'i').test(text),
  );

/** The words of every part. When some stand there twice, the ones nearest to the first part. */
function matchOf(parts: readonly RegExp[], { text, tokens }: Sentence): number[] | undefined {
  let from: number | undefined;
  const found: (readonly number[])[] = [];
  if (!parts.every((part) => mayMatch(part, text))) return undefined;
  for (const part of parts) {
    const all = [...text.matchAll(part)];
    const far = ({ index }: RegExpExecArray) => Math.abs(index - (from ?? 0));
    const [place] = all.filter(([words]) => words === all[0]?.[0]).sort((a, b) => far(a) - far(b));
    if (!place) return undefined;
    from ??= place.index;
    found.push(...tokens.slice(place.index, place.index + place[0].length));
  }
  return found.flat();
}

const meansWhat = toRegExp('mean|define|definition|stand for');
const whatIs = toRegExp('what (is|are)|explain|about|difference');
const aboutNow = toRegExp('<year>|today|now|current|latest|this');

/** "What is crude oil theft", "explain fuel subsidy": the glossary has the answer. */
function asksForMeaning(
  { text }: Sentence,
  tokens: readonly number[],
  terms: readonly Named[],
): boolean {
  if (text.search(meansWhat) >= 0) return true;
  return (
    text.search(whatIs) >= 0 &&
    text.search(aboutNow) < 0 &&
    terms.some((term) => tokens.every((token) => term.tokens.includes(token)))
  );
}
