// The response of the new assistant. The first assistant in legacy/ still returns the Answer type
// from src/shared/types.ts. The golden suite in tests/golden grades this shape.

export type Kind = 'answer' | 'clarify' | 'not_covered' | 'help' | 'denied';

export interface AskResponse {
  kind: Kind;
  title: string;
  /** How the question was read, in words. */
  interpretation: string;
  query: ParsedQuery;
  blocks: Block[];
  /** How much of the requested span the figures cover. */
  coverage?: Coverage;
  citations: Citation[];
  links: Link[];
  /** Complete questions to choose from. Only for the kind "clarify". */
  options?: Option[];
}

export type Intent =
  | 'series'
  | 'asset'
  | 'route'
  | 'regulator'
  | 'glossary'
  | 'state'
  | 'content'
  | 'reconciliation'
  | 'meta'
  | 'restricted'
  | 'none';

export type Operation =
  | 'latest'
  | 'point'
  | 'compare'
  | 'max'
  | 'min'
  | 'rank'
  | 'mean'
  | 'sum'
  | 'range'
  | 'trend'
  | 'share'
  | 'difference'
  | 'list'
  | 'locate'
  | 'describe'
  | 'define'
  | 'none';

export interface ParsedQuery {
  intent: Intent;
  operation: Operation;
  /** Series ids or derived ids. */
  measures: string[];
  /** Months as YYYY-MM, sorted. */
  periods: string[];
  /** Ids of assets, routes, states, regulators, glossary terms or content. */
  entities: string[];
  /** Only for the kind "not_covered": the id of the topic the site does not cover. */
  topic?: string;
}

export type Block =
  | { type: 'stat'; label: string; value: number; unit: string; period?: string; status?: string }
  | { type: 'text'; label: string; text: string }
  | { type: 'calc'; label: string; text: string; value?: number; unit?: string }
  | { type: 'table'; label: string; columns: string[]; rows: (string | number | null)[][] }
  | { type: 'list'; label: string; items: { text: string; href?: string }[] };

export interface Coverage {
  text: string;
  /** Months with a figure. */
  used: number;
  /** Months in the requested span. */
  expected: number;
  /** The months without a figure, as YYYY-MM. */
  missing: string[];
}

export interface Citation {
  /** The source id. */
  id: string;
  title: string;
  url: string;
  period: string;
  checkedOn: string;
}

export interface Link {
  label: string;
  href: string;
}

export interface Option {
  label: string;
  question: string;
}
