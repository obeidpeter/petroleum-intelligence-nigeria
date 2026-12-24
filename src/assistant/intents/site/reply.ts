// What the replies about the site have in common.
import type { Context, Draft, DraftBlock, ParsedQuery, SeriesView } from '../../contract.ts';
import { answerFrom, type Frame } from '../../respond/quote.ts';
import type { Words } from '../subject-words.ts';
import { prose } from '../../respond/blocks.ts';
import { listOf } from '../../respond/words.ts';
import { unique } from '../../../shared/unique.ts';

export interface SiteReply extends Omit<Frame, 'query'> {
  /** The words it understands besides those about the site. */
  knows: readonly Words[];
  /** The places of further words, such as the name of a figure. */
  tokens?: readonly number[];
  /** Addresses for respond/quote.ts. */
  from?: string;
  query?: Partial<ParsedQuery>;
  /** The pages say nothing of what is asked. The texts are the nearest that they have. */
  isUnsaid?: boolean;
}

export function draftOf(reply: SiteReply, ctx: Context): Draft | null {
  const { from = '', title, reading, query, before, after, cites, links, results } = reply;
  const frame = { title, reading, before, after, cites, links, results };
  const draft = answerFrom(from, { ...frame, query: { intent: 'meta', ...query } }, ctx);
  return draft && reply.isUnsaid ? { ...draft, kind: 'not_covered' } : draft;
}

export const siteBlock = (label: string, text: string): DraftBlock => prose(label, text);

export const sourceOf = (id: string, { data }: Context) =>
  data.sources.find((source) => source.id === id);

/** "NUPRC", or the full name of a publisher that is not known by its letters. */
export function publisherOf(id: string, ctx: Context): string {
  const { publisher = id, publisherId = '' } = sourceOf(id, ctx) ?? {};
  return /^(nuprc|nmdpra|cbn|nbs)$/.test(publisherId) ? publisherId.toUpperCase() : publisher;
}

/** Each publisher once. */
export const publishersOf = (ids: readonly string[], ctx: Context): string[] =>
  unique(ids.map((id) => publisherOf(id, ctx)));

export const citing = (ids: readonly string[]) => ids.map((source) => ({ source }));

export type View = SeriesView & { first: string; latest: string };

/** Undefined when no month is published. */
export const asView = (view: SeriesView | undefined): View | undefined =>
  view?.first && view.latest ? (view as View) : undefined;

/** The headline figures and the first figure of every group, in the order of the overview. */
export function mainViews({ measures }: Context): View[] {
  const groups = new Set<string>();
  const order = ({ measure }: SeriesView) => measure.display?.order ?? 0;
  return [...measures.values()]
    .flatMap((view) => (view.measure.display && asView(view)) ?? [])
    .sort((a, b) => order(a) - order(b))
    .filter(({ measure: { group, display } }) => {
      const isFirst = !groups.has(group);
      groups.add(group);
      return isFirst || display?.kpi;
    });
}

/** The source of the latest figure. A series may have one for each year. */
export const sourceIn = ({ measure, points, latest }: View): string =>
  points.get(latest)?.sources[0] ?? measure.sources[0] ?? '';

/** The documents behind the main figures. */
export const mainSources = (ctx: Context): string[] => unique(mainViews(ctx).map(sourceIn));

/** Every answer names a document. What the site says about itself stands in none. */
export function officialDocuments(ctx: Context): {
  block: DraftBlock;
  cites: { source: string }[];
} {
  const documents = mainSources(ctx);
  return {
    block: siteBlock(
      'Official documents',
      `The main figures here come from ${listOf(publishersOf(documents, ctx))}. The sources listed with this answer are their files.`,
    ),
    cites: citing(documents),
  };
}
