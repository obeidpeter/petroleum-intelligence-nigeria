// Where data/ says that two official figures differ, and why. The words of an answer come from
// there: from the guide on methods, the notes on single months and the tables that compare sources.
import { byId } from '../../../shared/by-id.ts';
import type { Context, SeriesView } from '../../contract.ts';
import { sentencesOf } from '../../respond/words.ts';

/** Another place than the series of this site in which an official figure is printed. */
export type Publication = 'report' | 'news' | 'banks' | 'cbn' | 'jodi' | 'satellite';

export interface Explained {
  /** The section of the guide, and words that only the right paragraph of it has. */
  section: string;
  has: string;
  /** For the list of all cases: what differs, and the start of the sentence that says how. */
  name?: string;
  says?: string;
  /** The measures that it is about. */
  measures: readonly string[];
  /** Where the other figure is printed. */
  from?: Publication;
  /** It is about these years or months only. */
  times?: readonly string[];
}

const oil = ['combined', 'crude', 'condensate', 'condensate-share'];
const crude = ['crude', 'crude-cbn', 'combined'];

/** A test makes sure that each of them finds one paragraph. */
export const explained: readonly Explained[] = [
  {
    section: 'methods-oil',
    has: 'news item',
    name: 'Oil and condensate',
    says: 'For October 2026',
    measures: ['combined'],
    from: 'news',
    times: ['2026-10'],
  },
  {
    section: 'methods-oil',
    has: 'known problem',
    name: 'Condensate in 2025',
    says: 'The monthly file adds up',
    measures: oil,
    from: 'report',
    times: ['2025'],
  },
  {
    section: 'methods-oil',
    has: 'For 2024 the annual',
    name: 'Oil in 2024, beside the reconciled figures for the year',
    says: 'Against them',
    measures: oil,
    from: 'report',
    times: ['2024'],
  },
  {
    section: 'methods-gas',
    has: 'is uncertain',
    name: 'Gas flared in 2025',
    says: 'NUPRC’s annual report gives more',
    measures: ['gas-flared', 'gas-flared-share'],
    from: 'report',
    times: ['2025', '2024'],
  },
  {
    section: 'methods-rigs',
    has: 'files disagree',
    name: 'Active rigs in August 2025',
    says: 'The statistics file gives',
    measures: ['rigs-active', 'rigs-moving', 'rigs-total'],
    times: ['2025-08'],
  },
  {
    section: 'methods-comparison',
    has: 'equals NUPRC’s',
    says: 'The Central Bank’s figure',
    measures: crude,
    from: 'cbn',
  },
  {
    section: 'methods-comparison',
    has: 'JODI is within',
    name: 'Crude oil in the JODI database',
    says: 'JODI is within',
    measures: crude,
    from: 'jodi',
  },
  {
    section: 'methods-satellite-flaring',
    has: 'for one year',
    name: 'Gas flared in 2021, seen by satellite',
    says: 'The satellite figure',
    measures: ['gas-flared'],
    from: 'satellite',
    times: ['2021'],
  },
  {
    section: 'methods-crude-price',
    has: 'look doubtful',
    name: 'Bonny Light price in eleven months',
    says: 'The monthly price differs',
    measures: ['price-crude'],
  },
];

/** Paragraphs that go with others, or with a question of another kind. */
export const also = {
  agreement: {
    section: 'methods-comparison',
    has: 'does not prove',
    measures: crude,
  },
  provisional: {
    section: 'methods-statuses',
    has: 'Provisional means',
    measures: [],
  },
  /** Two measures that people take for one. */
  gasSupply: {
    section: 'methods-fuel-supply',
    has: 'different measure',
    measures: ['gas-supply', 'domestic'],
  },
} satisfies Record<string, Explained>;

export const paragraphOf = ({ section, has }: Explained, { data }: Context) =>
  byId(data.guide, section)?.paragraphs.find(({ text }) => text.includes(has));

/** The sentence of the paragraph that says how the figures differ, without its full stop. */
export const saidIn = (item: Explained, ctx: Context): string =>
  sentencesOf(paragraphOf(item, ctx)?.text ?? '')
    .find((sentence) => sentence.startsWith(item.says ?? ''))
    ?.replace(/\.$/, '') ?? '';

/** What the guide says about this measure, for a time such as "2026-10", "2025" or "". */
export const passagesOn = (
  measure: string,
  from: Publication | undefined,
  time: string,
): Explained[] =>
  explained.filter(
    (item) =>
      item.measures.includes(measure) &&
      (!from || item.from === from) &&
      (!time ||
        // The comparison with a bank covers every month. It is shown when somebody asks for it.
        (item.times?.some((own) => own === time || own === time.slice(0, 4)) ?? from)),
  );

/**
 * What the method of a series says about annual reports that give other figures, for one time. It is
 * the only place that has it for gross gas. Every reply shows the method.
 */
export const reportsOn = ({ measure }: SeriesView, time: string): string | undefined =>
  sentencesOf(measure.method ?? '').find(
    (sentence) =>
      /\breports? .*(give|within)/.test(sentence) &&
      sentence.includes(time.slice(0, 4)) &&
      (Number(time.slice(5) || 12) > 9 || !sentence.includes('last quarter')),
  );
