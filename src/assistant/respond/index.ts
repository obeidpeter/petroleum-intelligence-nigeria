// The only place that makes an AskResponse. An intent hands over a draft. What every answer needs,
// such as its sources, how complete the figures are and the notes on them, is added or insisted on
// here, so no intent can forget it.
import { linkAddress } from '../../shared/links.ts';
import { isPeriod } from '../../shared/periods.ts';
import type {
  AskResponse,
  Block,
  Citation,
  Context,
  Correction,
  Draft,
  DraftBlock,
  Link,
} from '../contract.ts';
import { coverageOf } from './coverage.ts';
import { storedInputs } from './inputs.ts';
import { leadsSomewhere, linkToRecord, nameFor } from './links.ts';
import { methodOf, notesOn } from './notes.ts';
import { listOf } from './words.ts';

/** A draft that breaks a rule. This is a mistake in an intent, never in a question. */
export class DraftError extends Error {}

/** What the pipeline knows about the reading of the question. */
export interface Reading {
  corrections: readonly Correction[];
  /** Words that nobody understood and that did not stop the answer. */
  notUsed: readonly string[];
}

export function respond(draft: Draft, reading: Reading, context: Context): AskResponse {
  const { kind, title, query, options, results = [] } = draft;
  const demand = (condition: boolean, problem: string) => {
    if (!condition) throw new DraftError(`${title || 'A reply without a title'}: ${problem}`);
  };
  const { data, measures } = context;

  demand(Boolean(title.trim()), 'it needs a title');
  demand(/[.?]$/.test(draft.reading), 'the reading must be a whole sentence');
  for (const id of query.measures) demand(measures.has(id), `there is no measure "${id}"`);
  for (const month of query.periods) demand(isPeriod(month), `"${month}" is not a month`);
  for (const entity of query.entities)
    demand(nameFor(entity, context) !== undefined, `there is no record "${entity}" (kind/id)`);
  if (query.topic !== undefined)
    demand(
      data.topics.some((topic) => topic.id === query.topic),
      `there is no topic "${query.topic}"`,
    );
  if (kind === 'clarify') {
    const questions = new Set(options?.map((option) => option.question));
    demand(questions.size >= 2, 'a question back needs two questions to choose from');
  } else demand(!options, 'only a question back has options');

  const citations = citationsFor(draft, context, demand);
  const links = linksFor(draft, context, demand);
  const own = (draft.blocks ?? []).map((block) => finished(block, context, demand));
  const blocks: Block[] = [
    ...own,
    ...notesOn(results, context, own),
    ...methodOf(results, context),
  ];
  if (kind === 'not_covered')
    demand(
      blocks.length > 0 || query.topic !== undefined,
      'a refusal needs a block that says why, or a topic',
    );
  if (kind === 'answer') {
    demand(Boolean(draft.blocks?.length), 'an answer needs content');
    demand(citations.length > 0, 'an answer needs a source');
    demand(links.length > 0, 'an answer needs a link to where it can be checked');
    if (query.measures.length)
      demand(
        results.some((result) => result.value !== null),
        'an answer about a measure needs the calculation behind it',
      );
  }
  const coverage = results.length ? coverageOf(results, context) : undefined;

  return {
    kind,
    title,
    interpretation: [draft.reading, ...remarks(reading)].join(' '),
    query: {
      ...query,
      periods: [...new Set(query.periods)].sort(),
      measures: [...new Set(query.measures)],
      entities: [...new Set(query.entities)],
    },
    blocks,
    ...(coverage ? { coverage } : {}),
    citations,
    links,
    ...(options ? { options: [...options] } : {}),
  };
}

type Demand = (condition: boolean, problem: string) => void;

/** `Read "agust" as August.` and `Not used: "Mr Ade".` */
function remarks({ corrections, notUsed }: Reading): string[] {
  const read = new Map(corrections.map((item) => [`${item.written} ${item.read}`, item]));
  return [
    ...[...read.values()].map((item) => `Read "${item.written}" as ${item.read}.`),
    ...(notUsed.length ? [`Not used: ${listOf(notUsed.map((words) => `"${words}"`))}.`] : []),
  ];
}

/** Checks the parts of a block that an intent can get wrong, and turns its links into addresses. */
function finished(block: DraftBlock, { data }: Context, demand: Demand): Block {
  if (block.type === 'table')
    for (const row of block.rows)
      demand(
        row.length === block.columns.length,
        `a row of "${block.label}" has ${row.length} cells for ${block.columns.length} columns`,
      );
  if (block.type !== 'list') return block;
  return {
    ...block,
    items: block.items.map(({ text, to }) => {
      if (to === undefined) return { text };
      demand(leadsSomewhere(to, data), `the link "${to}" leads nowhere`);
      return { text, href: linkAddress(to) };
    }),
  };
}

/** The sources of the figures, then those the intent named, each once with all its places. */
function citationsFor(draft: Draft, { data, measures }: Context, demand: Demand): Citation[] {
  const cited = new Map<string, Set<string>>();
  const cite = (id: string, locator?: string) => {
    const locators = cited.get(id) ?? new Set();
    cited.set(id, locator ? locators.add(locator) : locators);
  };
  for (const result of draft.results ?? []) {
    for (const id of result.measures) measures.get(id)?.measure.sources.forEach((it) => cite(it));
    for (const point of result.points) point.sources.forEach((it) => cite(it));
  }
  for (const { source, locator } of draft.cites ?? []) cite(source, locator);
  return [...cited].flatMap(([id, locators]) => {
    const source = data.sources.find((item) => item.id === id);
    demand(source !== undefined, `there is no source "${id}"`);
    if (!source) return [];
    const { title, url, checkedOn } = source;
    return {
      id,
      title,
      url,
      period: source.period ?? source.published,
      checkedOn,
      ...(locators.size ? { locators: [...locators] } : {}),
    };
  });
}

/** The links of the intent, then one for each measure in the results. */
function linksFor(draft: Draft, context: Context, demand: Demand): Link[] {
  const links = new Map<string, string>();
  const add = ({ to, label }: { to: string; label: string }) => {
    demand(leadsSomewhere(to, context.data), `the link "${to}" leads nowhere`);
    if (!links.has(to)) links.set(to, label);
  };
  for (const link of draft.links ?? []) add(link);
  const shown = (draft.results ?? []).flatMap((result) => result.measures);
  // A derived measure has no page of its own yet, so its parts are shown.
  for (const id of [...draft.query.measures, ...shown])
    for (const part of storedInputs(id, context.measures)) {
      const link = linkToRecord('measure', part, context);
      if (link) add(link);
    }
  if (draft.kind !== 'answer' && draft.kind !== 'denied')
    add({ to: 'sources', label: 'See the sources' });
  return [...links].map(([to, label]) => ({ label, href: linkAddress(to) }));
}
