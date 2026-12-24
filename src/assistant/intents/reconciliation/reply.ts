// How the replies about the figures are put together, and what several of them say.
import { byId } from '../../../shared/by-id.ts';
import { formatPeriod, periodRange } from '../../../shared/periods.ts';
import type {
  Calculation,
  Cell,
  Context,
  Draft,
  DraftBlock,
  Operation,
  SeriesView,
} from '../../contract.ts';
import { point } from '../../engine/index.ts';
import { prose } from '../../respond/blocks.ts';
import { measureInText } from '../../respond/words.ts';
import { paragraphOf, type Explained } from './passages.ts';

interface Parts {
  title: string;
  reading: string;
  operation?: Operation;
  /** Every measure for every month, unless there are other results. */
  views?: readonly SeriesView[];
  months?: readonly string[];
  results?: readonly Calculation[];
  blocks?: readonly DraftBlock[];
  /** Paragraphs of the guide. They follow the blocks, and give sources and links. */
  passages?: readonly Explained[];
  /** Sources and links beside those of the passages. */
  cites?: Draft['cites'];
  links?: Draft['links'];
  /** A table that the reply is made from. */
  table?: string | undefined;
  /** What was asked for is not on the site, although the measure has figures. */
  isRefused?: boolean;
}

/** respond() adds the notes on the months, what is published, the method and the sources. */
export function replyTo(parts: Parts, ctx: Context): Draft {
  const { title, reading, operation = 'describe', views = [], months = [] } = parts;
  const { passages = [], blocks = [], cites = [], links = [] } = parts;
  const results =
    parts.results ?? views.flatMap((view) => months.map((month) => point(view, month)));
  const { data } = ctx;
  const sections = data.guide.filter(({ id }) => passages.some(({ section }) => section === id));
  const paragraphs = passages.flatMap((item) => paragraphOf(item, ctx) ?? []);
  const tables = data.tables.filter(({ id }) => id === parts.table);
  const isEmpty = views.length > 0 && results.every(({ value }) => value === null);
  return {
    kind: parts.isRefused || isEmpty ? 'not_covered' : 'answer',
    title,
    reading,
    query: {
      intent: 'reconciliation',
      operation,
      measures: views.map(({ measure }) => measure.id),
      periods: [...months],
      entities: sections.map(({ id }) => `guide/${id}`),
    },
    blocks: [
      ...blocks,
      ...paragraphs.map((paragraph) => prose('From the guide to the figures', paragraph.text)),
    ],
    results,
    cites: [
      ...tables.map(({ source }) => ({ source })),
      ...paragraphs.flatMap((paragraph) => paragraph.cites),
      ...cites,
    ],
    links: [
      ...tables.map(({ id, shortTitle }) => ({
        label: `See the table "${shortTitle}"`,
        to: `catalogue/${id}`,
      })),
      ...sections.map(({ id, title: name }) => ({
        label: `Read about "${name}"`,
        to: `guide/${id}`,
      })),
      ...links,
    ],
  };
}

/** The months of a time: "2026-06" or "2025". */
export const monthsOf = (time: string): string[] =>
  time.length > 4 ? [time] : time ? periodRange(`${time}-01`, `${time}-12`) : [];

/** " in June 2026", " in 2025" or nothing. */
export const inTime = (time: string): string =>
  time && ` in ${time.length > 4 ? formatPeriod(time) : time}`;

/** "crude oil production in June 2026", in the middle of a sentence. */
export const subjectOf = ({ measure }: SeriesView, time = ''): string =>
  measureInText(measure) + inTime(time);

/** The rows of a table by the id of the column. Empty when the site does not have the table. */
export function rowsOf(id: string, { data }: Context): Record<string, Cell>[] {
  const table = byId(data.tables, id);
  return (table?.rows ?? []).map((row) =>
    Object.fromEntries(
      table?.columns.map((column, index) => [column.id, row[index] ?? null]) ?? [],
    ),
  );
}
