import { formatNumber } from '../shared/format.ts';
import type { SiteData } from '../shared/types.ts';
import type { AskResponse, Block, ParsedQuery } from './contract.ts';

export interface Context {
  data: SiteData;
  q: string;
  now: string;
  reviewerRecord?: string | undefined;
}

type Details = Pick<AskResponse, 'title'> &
  Partial<Omit<AskResponse, 'title' | 'query' | 'citations'>> &
  Pick<ParsedQuery, 'intent'> &
  Partial<ParsedQuery> & { sources?: string[] };

export const text = (label: string, text: string): Block => ({ type: 'text', label, text });

/** Resolve citations from the same validated snapshot as the figures. */
export function reply({ data }: Context, details: Details): AskResponse {
  const {
    kind = 'answer',
    title,
    interpretation = title,
    intent,
    operation = 'none',
    measures = [],
    periods = [],
    entities = [],
    topic,
    blocks = [],
    coverage,
    sources = [],
    links = [],
    options,
  } = details;
  const citations = [...new Set(sources)].map((key) => {
    const source = data.sources.find((s) => s.id === key);
    if (!source) throw new Error('Missing citation for ' + key);
    const { id, title, url, period, checkedOn } = source;
    return { id, title, url, period: period ?? source.published, checkedOn };
  });
  return {
    kind,
    title,
    interpretation,
    query: {
      intent,
      operation,
      measures,
      periods: [...new Set(periods)].sort(),
      entities,
      ...(topic ? { topic } : {}),
    },
    blocks,
    citations,
    links,
    ...(coverage ? { coverage } : {}),
    ...(options ? { options } : {}),
  };
}

// Preserve the source precision when rescaling kb/d or MMSCF into larger units.
// August's 1.50019 million b/d would otherwise appear equal to a 1.5 threshold.
export function display(value: number, unit?: string) {
  const precise =
    unit === 'million barrels per day' ||
    unit === 'million barrels' ||
    unit === 'Bscf' ||
    unit === 'Bscf/d';
  return precise
    ? value.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 5 })
    : formatNumber(value);
}
