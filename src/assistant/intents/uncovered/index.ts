// What the site has nothing on, from data/topics/: the reason, and the nearest thing it has. A
// refusal names no figure that could be taken for the answer. Why a figure changed is in causes.ts,
// and why a month has none in missing.ts.
import { formatDate } from '../../../shared/format.ts';
import { formatPeriod, formatPeriods, periodRange } from '../../../shared/periods.ts';
import type { Entity } from '../../../shared/types.ts';
import type { Context, Draft, IntentModule, Span, TaggedQuestion } from '../../contract.ts';
import { otherNames } from '../../lexicon/common-words.ts';
import { textBlock } from '../../respond/blocks.ts';
import { linksToNamed, nameOf } from '../../respond/links.ts';
import { sentencesOf, stateText, upperFirst } from '../../respond/words.ts';
import { spansOf } from '../../taggers/span.ts';
import { examplesFor } from '../../taggers/topics/index.ts';
import { confidence } from '../confidence.ts';
import { notAnswered, partsOf } from '../parts.ts';
import { asksForCause, explainChange, readChange } from './causes.ts';
import { readMissing, withoutFigure } from './missing.ts';

const uncovered: IntentModule = {
  priority: 20,

  score(question, context) {
    const change = readChange(question, context);
    if (change)
      return {
        score: confidence.certain,
        reason: 'asks why a figure changed',
        uses: change.uses,
        words: change.words,
      };
    const missing = readMissing(question, context);
    if (missing)
      return {
        score: confidence.certain,
        reason: 'asks why a month has no figure',
        uses: missing.uses,
        words: missing.words,
      };
    const topics = topicsIn(question, context);
    if (!topics.length) return null;
    const words = wordsAbout(question);
    return {
      score: spansOf(question, 'topic').length ? confidence.certain : confidence.likely,
      reason: `not covered: ${topics.map(({ id }) => id).join(', ')}`,
      uses: question.spans.filter(({ tokens }) => tokens.every((token) => words.has(token))),
      words: [...words],
      loose: true,
    };
  },

  run(question, context) {
    const change = readChange(question, context);
    if (change) return explainChange(change, context);
    const missing = readMissing(question, context);
    if (missing) return withoutFigure(missing.view, missing.month);
    const topics = topicsIn(question, context);
    return topics.length ? refusal(topics, question, context) : null;
  },
};
export default uncovered;

/** The subjects of the question, in its order. */
function topicsIn(question: TaggedQuestion, context: Context): Entity.Topic[] {
  const found = spansOf(question, 'topic').flatMap(({ value }) => value.ids);
  const ids = found.length || !asksForCause(question) ? found : ['causes'];
  const all = ids.includes('causes') ? [...ids, ...narrowed(question, context)] : ids;
  return [...new Set(all)].flatMap((id) => context.data.topics.find((it) => it.id === id) ?? []);
}

/** "Why did Shell's production fall?" has two reasons not to be answered. */
function narrowed({ spans }: TaggedQuestion, { data, lexicon }: Context): string[] {
  return spans.flatMap((span) => {
    if (span.type === 'place') return span.value.kind === 'country' ? [] : ['state-production'];
    if (span.type !== 'entity') return [];
    const { kind, ids } = span.value;
    const isField = data.assets.some(({ id, layer }) => ids.includes(id) && layer === 'field');
    if (kind === 'asset') return isField ? ['field-production'] : [];
    // A regulator has a glossary term, and a company has none but NNPC.
    const isCompany = ids.some((id) => id === 'nnpc' || !lexicon.bodies.get(id)?.term);
    return kind === 'body' && isCompany ? ['operator-production'] : [];
  });
}

/** Every word of the questions that have a subject in them. The refusal is about all of it. */
function wordsAbout(question: TaggedQuestion): Set<number> {
  const subject = new Set(spansOf(question, 'topic').flatMap(({ tokens }) => tokens));
  const parts = partsOf(question);
  const own = parts.filter((part) => part.some(({ index }) => subject.has(index)));
  return new Set((own.length ? own : parts).flat().map(({ index }) => index));
}

/** "Single rigs: names, places and owners" has a colon of its own. */
const labelOf = ({ label }: Entity.Topic) => label.replace(/: (.+)$/, ' ($1)');

/**
 * The first line. Most reasons begin with it: "The site holds no retail fuel prices." Where one
 * begins with what the site does have, the subject is named.
 */
function firstLine(topic: Entity.Topic, words: string): string {
  const { id, reason } = topic;
  if (id === 'causes') return 'This site does not say why a figure changed';
  if (id === 'unmapped-asset')
    return `"${words.replace(/^((show|find|where|near(by|est)?|closest|is|are) )+/i, '')}" is not on the map of this site`;
  const [first = ''] = reason.split(/\.(?: (?=\p{Lu})|$)/u);
  const isAnswer =
    /^((The|This) (site|term|steps)|No) /.test(first) && /\b(no|not|only|none)\b/i.test(first);
  return isAnswer ? first : `${labelOf(topic)}: not on this site`;
}

function refusal(
  topics: readonly Entity.Topic[],
  question: TaggedQuestion,
  context: Context,
): Draft {
  // "Why did Shell's production fall?" is answered first by what is missing altogether.
  const [first, ...others] = topics as [Entity.Topic, ...Entity.Topic[]];
  const ordered = first.id === 'causes' ? [...others, first] : topics;
  const lines = ordered.map((topic) => {
    const span = spansOf(question, 'topic').find(({ value }) => value.ids.includes(topic.id));
    return firstLine(topic, span?.surface ?? '');
  });
  const details = detailsOf(question, context);
  const assets = assetsIn(question, context);
  const examples = ordered.flatMap((topic) => examplesFor(topic, context.data));
  return {
    kind: 'not_covered',
    title: lines.join('. '),
    reading: `${ordered.map(labelOf).join('; ')}${details ? `: ${details}` : ''}.`,
    query: {
      intent: 'none',
      operation: 'none',
      measures: [],
      periods: [],
      entities: assets.map(({ id }) => `asset/${id}`),
      topic: first.id,
    },
    blocks: [
      ...ordered.map((topic) =>
        textBlock(topics.length > 1 ? labelOf(topic) : 'Why', topic.reason),
      ),
      ...examples.map(({ example = '' }) => textBlock('What the site has', example)),
      ...assets.map((asset) => textBlock(asset.name, factsOf(asset))),
      ...notAnswered(question, wordsAbout(question)),
    ],
    cites: examples.flatMap(({ cites }) => cites),
    links: [...topics.flatMap(({ nearest }) => nearest), ...linksToNamed(question, context)],
  };
}

/** The records on the map that the question names, when it is clear which. */
const assetsIn = (question: TaggedQuestion, { data }: Context): Entity.Asset[] =>
  spansOf(question, 'entity')
    .filter(({ value }) => value.kind === 'asset' && value.ids.length === 1)
    .slice(0, 2)
    .flatMap(({ value }) => data.assets.find(({ id }) => id === value.ids[0]) ?? []);

const licence = /\b(OML|OPL|PML|PPL) \d+/g;
const date = /\b(\d{1,2} )?([A-Z][a-z]+ )?(19|20)\d\d\b/g;

/**
 * What the map says about a record, without sentences that have an amount: a capacity would look
 * like the output that was asked for.
 */
function factsOf({ description, status, statusAsOf }: Entity.Asset): string {
  const sentences = sentencesOf(description).filter(
    (sentence) => !/\d|capacity/.test(sentence.replace(licence, '').replace(date, '')),
  );
  const state = status.replace('-', ' ');
  return [
    ...sentences,
    statusAsOf && status !== 'not-stated'
      ? `Status on the map: ${state}, as of ${formatDate(statusAsOf)}.`
      : 'Its status is not stated, which does not mean that it is closed.',
  ].join(' ');
}

/** "Rivers State, June 2026": the names and the time in the question, as they were read. */
function detailsOf(question: TaggedQuestion, context: Context): string {
  const names = question.spans.flatMap((span) => nameIn(span, context) ?? []);
  const companies = spansOf(question, 'topic')
    .flatMap(({ tokens }) => tokens.flatMap((index) => question.tokens[index] ?? []))
    .filter(({ text }) => otherNames.includes(text))
    .map(({ surface }) => surface.replace(/['’]s$/, ''));
  const known = [...names, ...companies.filter((name) => !names.join().includes(name))];
  const months = spansOf(question, 'period').flatMap(({ value }) => {
    if (value.form === 'month') return formatPeriod(value.month);
    if (value.form !== 'span' || value.from === 'first' || value.to === 'latest') return [];
    return value.label ?? formatPeriods(periodRange(value.from, value.to));
  });
  return [...new Set([...known, ...months])].join(', ');
}

function nameIn(span: Span, context: Context): string | undefined {
  if (span.type === 'place') {
    const { kind, id } = span.value;
    const state = kind === 'state' ? nameOf(`state/${id}`, context) : undefined;
    return state === undefined ? upperFirst(span.surface) : stateText(state);
  }
  if (span.type !== 'entity' || span.confidence < 0.5) return undefined;
  const { kind, ids } = span.value;
  const [id, ...others] = ids;
  if (!/^(asset|body|block|route)$/.test(kind) || id === undefined || others.length)
    return undefined;
  const name = nameOf(`${kind}/${id}`, context);
  const [word = ''] = span.surface.toLowerCase().split(' ');
  // "Obiafu–Obrikom–Oben pipeline (OB3)", so that people find the name that they wrote.
  return name && !name.toLowerCase().includes(word) ? `${name} (${span.surface})` : name;
}
