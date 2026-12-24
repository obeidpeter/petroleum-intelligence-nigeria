// What the site has nothing on, from data/topics/: the reason, and the nearest thing it has. A
// refusal names no figure that could be taken for the answer. Why a figure changed is in causes.ts,
// and why a month has none in missing.ts.
import { byId } from '../../../shared/by-id.ts';
import { formatDate } from '../../../shared/format.ts';
import { formatPeriod, formatPeriods, periodRange } from '../../../shared/periods.ts';
import type { Entity } from '../../../shared/types.ts';
import type { Context, Draft, IntentModule, Span, TaggedQuestion } from '../../contract.ts';
import { otherNames } from '../../lexicon/common-words.ts';
import { prose, noQuery } from '../../respond/blocks.ts';
import { linksToNamed, nameFor } from '../../respond/links.ts';
import { sentencesOf, stateText, capital } from '../../respond/words.ts';
import { indexesOf, spansOf, tokensOf, wordsOf } from '../../taggers/span.ts';
import { examplesFor } from '../../taggers/topics/index.ts';
import { unique } from '../../../shared/unique.ts';
import { certain, likely, weak } from '../confidence.ts';
import { notAnswered, partsOf } from '../parts.ts';
import { passagesFor } from '../passages.ts';
import { asksForFigure } from '../reply.ts';
import { asksForCause, explainChange, readChange } from './causes.ts';
import { readMissing, withoutFigure } from './missing.ts';

const uncovered: IntentModule = {
  priority: 20,

  score(q, ctx) {
    const change = readChange(q, ctx);
    if (change)
      return {
        score: certain,
        reason: 'asks why a figure changed',
        uses: change.uses,
        words: change.words,
      };
    const missing = readMissing(q, ctx);
    if (missing)
      return {
        score: certain,
        reason: 'asks why a month has no figure',
        uses: missing.uses,
        words: missing.words,
      };
    const topics = topicsIn(q, ctx);
    if (!topics.length) return null;
    const words = wordsAbout(q);
    // "A list of the companies that hold leases" asks for names, and no rule gives them.
    const wantsNames =
      /\b(lists?|names?) of (all |the )*(\w+ )?(companies|firms|operators|holders|owners)\b/;
    // "The floor price of gas for industries": a sentence that says all of it is no refusal.
    const [best] = passagesFor(q, ctx);
    const isAnswered =
      best &&
      best.score >= 0.84 &&
      !best.isOpen &&
      !best.missing.length &&
      new Set([...best.said, ...best.titled].map((at) => q.tokens[at]?.text)).size > 3 &&
      /^(guide|term)$/.test(best.record.kind) &&
      partsOf(q).length < 2 &&
      !wantsNames.test(wordsOf(q)) &&
      !asksForFigure(q);
    return {
      score: isAnswered ? weak : spansOf(q, 'topic').length ? certain : likely,
      reason: `not covered: ${topics.map(({ id }) => id).join(', ')}`,
      uses: q.spans.filter(({ tokens }) => tokens.every((token) => words.has(token))),
      words: [...words],
      loose: true,
    };
  },

  run(q, ctx) {
    const change = readChange(q, ctx);
    if (change) return explainChange(change, ctx);
    const missing = readMissing(q, ctx);
    if (missing) return withoutFigure(missing.view, missing.month);
    const topics = topicsIn(q, ctx);
    return topics.length ? refuse(topics, q, ctx) : null;
  },
};
export default uncovered;

/** The subjects of the question, in its order. */
function topicsIn(q: TaggedQuestion, ctx: Context): Entity.Topic[] {
  const found = spansOf(q, 'topic').flatMap(({ value }) => value.ids);
  const ids = found.length || !asksForCause(q) ? found : ['causes'];
  const all = ids.includes('causes') ? [...ids, ...narrowed(q, ctx)] : ids;
  return unique(all).flatMap((id) => ctx.data.topics.find((it) => it.id === id) ?? []);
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
function wordsAbout(q: TaggedQuestion): Set<number> {
  const subject = new Set(tokensOf(spansOf(q, 'topic')));
  const parts = partsOf(q);
  const own = parts.filter((part) => part.some(({ index }) => subject.has(index)));
  return new Set(indexesOf((own.length ? own : parts).flat()));
}

/** "Single rigs: names, places and owners" has a colon of its own. */
const labelOf = ({ label }: Entity.Topic) => label.replace(/: (.+)$/, ' ($1)');

/**
 * The first line. Most reasons begin with it: "The site holds no retail fuel prices." Where one
 * begins with what the site does have, the subject is named.
 */
function firstLine(topic: Entity.Topic, words: string): string {
  const { id, reason } = topic;
  if (id === 'unmapped-asset')
    return `"${words.replace(/^((show|find|where|near(by|est)?|closest|is|are) )+/i, '')}" is not on the map of this site`;
  if (id === 'causes') return 'This site does not say why a figure changed';
  const sentences = reason.split(/\.(?: (?=\p{Lu})|$)/u);
  const isSwallowed =
    id === 'emergency' && /\b(sw?allow|drank|drink|drunk|breath|inhal)/i.test(words);
  const first = (isSwallowed && sentences.find((it) => /medical/.test(it))) || sentences[0]!;
  const isAnswer =
    // What to do in danger comes before what the site is.
    id === 'emergency' ||
    (/^((The|This) (site|term|steps)|No) /.test(first) && /\b(no|not|only|none)\b/i.test(first));
  return isAnswer ? first : `${labelOf(topic)}: not on this site`;
}

function refuse(topics: readonly Entity.Topic[], q: TaggedQuestion, ctx: Context): Draft {
  // "Why did Shell's production fall?" is answered first by what is missing altogether.
  const [first, ...others] = topics as [Entity.Topic, ...Entity.Topic[]];
  const ordered = first.id === 'causes' ? [...others, first] : topics;
  const lines = ordered.map((topic) => {
    const span = spansOf(q, 'topic').find(({ value }) => value.ids.includes(topic.id));
    return firstLine(topic, span?.surface ?? '');
  });
  const details = detailsOf(q, ctx);
  const assets = assetsIn(q, ctx);
  const examples = ordered.flatMap((topic) => examplesFor(topic, ctx.data));
  return {
    kind: 'not_covered',
    title: lines.join('. '),
    reading: `${ordered.map(labelOf).join('; ')}${details ? `: ${details}` : ''}.`,
    query: {
      ...noQuery,
      entities: assets.map(({ id }) => `asset/${id}`),
      topic: first.id,
    },
    blocks: [
      ...ordered.map((topic) => prose(topics.length > 1 ? labelOf(topic) : 'Why', topic.reason)),
      ...examples.map(({ example = '' }) => prose('What the site has', example)),
      ...assets.map((asset) => prose(asset.name, factsOf(asset))),
      ...notAnswered(q, wordsAbout(q)),
    ],
    cites: examples.flatMap(({ cites }) => cites),
    links: [...topics.flatMap(({ nearest }) => nearest), ...linksToNamed(q, ctx)],
  };
}

/** The records on the map that the question names, when it is clear which. */
const assetsIn = (q: TaggedQuestion, { data }: Context): Entity.Asset[] =>
  spansOf(q, 'entity')
    .filter(({ value }) => value.kind === 'asset' && value.ids.length === 1)
    .slice(0, 2)
    .flatMap(({ value }) => byId(data.assets, value.ids[0]) ?? []);

const licence = /\b(OML|OPL|PML|PPL) \d+/g;
const onDay = /\b(\d{1,2} )?([A-Z][a-z]+ )?(19|20)\d\d\b/g;

/**
 * What the map says about a record, without sentences that have an amount: a capacity would look
 * like the output that was asked for.
 */
function factsOf({ description, status, statusAsOf }: Entity.Asset): string {
  const sentences = sentencesOf(description).filter(
    (sentence) => !/\d|capacity/.test(sentence.replace(licence, '').replace(onDay, '')),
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
function detailsOf(q: TaggedQuestion, ctx: Context): string {
  const names = q.spans.flatMap((span) => nameIn(span, ctx) ?? []);
  const companies = spansOf(q, 'topic')
    .flatMap(({ tokens }) => tokens.flatMap((index) => q.tokens[index] ?? []))
    .filter(({ text }) => otherNames.includes(text))
    .map(({ surface }) => surface.replace(/['’]s$/, ''));
  const known = [...names, ...companies.filter((name) => !names.join().includes(name))];
  const months = spansOf(q, 'period').flatMap(({ value }) => {
    if (value.form === 'month') return formatPeriod(value.month);
    if (value.form !== 'span' || value.from === 'first' || value.to === 'latest') return [];
    return value.label ?? formatPeriods(periodRange(value.from, value.to));
  });
  return unique([...known, ...months]).join(', ');
}

function nameIn(span: Span, ctx: Context): string | undefined {
  if (span.type === 'place') {
    const { kind, id } = span.value;
    const state = kind === 'state' ? nameFor(`state/${id}`, ctx) : undefined;
    return state === undefined ? capital(span.surface) : stateText(state);
  }
  if (span.type !== 'entity' || span.confidence < 0.5) return undefined;
  const { kind, ids } = span.value;
  const [id, ...others] = ids;
  if (!/^(asset|body|block|route)$/.test(kind) || id === undefined || others.length)
    return undefined;
  const name = nameFor(`${kind}/${id}`, ctx);
  const [word = ''] = span.surface.toLowerCase().split(' ');
  // "Obiafu–Obrikom–Oben pipeline (OB3)", so that people find the name that they wrote.
  return name && !name.toLowerCase().includes(word) ? `${name} (${span.surface})` : name;
}
