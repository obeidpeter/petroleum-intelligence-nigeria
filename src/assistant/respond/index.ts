// The only place that makes an AskResponse. An intent hands over a draft. What every answer needs,
// such as its sources and how complete the figures are, is added or insisted on here, so no intent
// can forget it.
import type { SiteData } from '../../shared/types.ts';
import { kindsOn, linkAddress, parseSiteLink } from '../../shared/links.ts';
import { inputsOf } from '../../shared/measures.ts';
import { isPeriod } from '../../shared/periods.ts';
import type {
  AskResponse,
  Block,
  Calculation,
  Citation,
  Context,
  Correction,
  Draft,
  Link,
} from '../contract.ts';
import { coverageOf } from './coverage.ts';
import { listOf, lowerFirst } from './words.ts';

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
  const blocks: Block[] = [...(draft.blocks ?? []), ...methodOf(results)];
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

/** The notes of the calculations, each once. */
function methodOf(results: readonly Calculation[]): Block[] {
  const notes = [...new Set(results.flatMap((result) => result.notes))];
  return notes.length ? [{ type: 'text', label: 'Method', text: notes.join(' ') }] : [];
}

/** The sources of the figures, then those the intent named. */
function citationsFor(draft: Draft, { data, measures }: Context, demand: Demand): Citation[] {
  const ofMeasures = (draft.results ?? []).flatMap((result) => [
    ...result.measures.flatMap((id) => measures.get(id)?.measure.sources ?? []),
    ...result.points.flatMap((point) => point.sources),
  ]);
  return [...new Set([...ofMeasures, ...(draft.cites ?? [])])].flatMap((id) => {
    const source = data.sources.find((item) => item.id === id);
    demand(source !== undefined, `there is no source "${id}"`);
    if (!source) return [];
    const { title, url, checkedOn } = source;
    return { id, title, url, period: source.period ?? source.published, checkedOn };
  });
}

/** The links of the intent, then one for each measure in the results. */
function linksFor(draft: Draft, { data, measures }: Context, demand: Demand): Link[] {
  const links = new Map<string, string>();
  const add = (to: string, label: string) => {
    demand(exists(to, data), `the link "${to}" leads nowhere`);
    if (!links.has(to)) links.set(to, label);
  };
  for (const { to, label } of draft.links ?? []) add(to, label);
  const shown = (draft.results ?? []).flatMap((result) => result.measures);
  for (const id of [...draft.query.measures, ...shown]) {
    const measure = measures.get(id)?.measure;
    if (!measure) continue;
    // A derived measure has no page of its own yet, so its parts are shown.
    for (const part of measure.formula ? storedInputs(id, measures) : [id])
      add(
        `explore/${part}`,
        `See ${lowerFirst(measures.get(part)?.measure.name ?? part)} by month`,
      );
  }
  if (draft.kind !== 'answer' && draft.kind !== 'denied') add('sources', 'See the sources');
  return [...links].map(([to, label]) => ({ label, href: linkAddress(to) }));
}

/** The stored series that a derived measure is made of. */
function storedInputs(id: string, measures: Context['measures']): string[] {
  const formula = measures.get(id)?.measure.formula;
  return formula ? inputsOf(formula).flatMap((input) => storedInputs(input, measures)) : [id];
}

/** Whether a link has a page, and the page a record with this id. */
function exists(to: string, data: SiteData): boolean {
  if (to.startsWith('https://')) return true;
  const link = parseSiteLink(to);
  if (!link) return false;
  return (
    link.id === undefined ||
    kindsOn(link.page).some((kind) => data[kind].some((record) => record.id === link.id))
  );
}
