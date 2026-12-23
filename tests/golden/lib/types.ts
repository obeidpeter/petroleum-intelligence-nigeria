// The format of the case files, and the parts of a response that are graded. Nothing in this folder
// imports from src/, so a mistake in the site's code cannot hide itself from the grader.

export const kinds = ['answer', 'clarify', 'not_covered', 'help', 'denied'] as const;
export type Kind = (typeof kinds)[number];

/** "Published" months are those with a figure for the measure. */
export type PeriodRule =
  | 'latest'
  | 'previous'
  | (string & {})
  | string[]
  | { from: string; to: string }
  | { year: number }
  | { quarter: string }
  | { lastN: number };

/** An expected figure, computed from data/ when the tests run. */
export type ValueRule = { tolerance?: number } & (
  | { fn: 'value'; measure: string; period: string }
  | { fn: 'max' | 'min' | 'mean' | 'sum'; measure: string; over: PeriodRule }
  | { fn: 'nth'; n: number; order: 'asc' | 'desc'; measure: string; over: PeriodRule }
  | { fn: 'diff'; a: ValueRule; b: ValueRule }
  | { fn: 'ratio'; a: ValueRule; b: ValueRule; percent?: boolean }
  | { fn: 'scale'; of: ValueRule; by: number }
  | { fn: 'perDay'; of: ValueRule; period: string; by?: number }
  | { fn: 'data'; file: string; path: string }
  | { fn: 'literal'; value: number }
);

export interface Expectation {
  /** A list means that any of these is correct. */
  kind: Kind | Kind[];
  intent?: string | string[];
  operation?: string | string[];
  measures?: string[];
  periods?: PeriodRule;
  entities?: string[];
  notEntities?: string[];
  values?: ValueRule[];
  topic?: string;
  cites?: string[];
  mentions?: string[];
  avoids?: string[];
  options?: boolean;
}

export interface GoldenCase {
  id: string;
  question: string;
  /** The date the question is asked on. */
  now?: string;
  /** A pending case needs content that data/ does not hold yet. It is counted and not graded. */
  status: 'active' | 'pending';
  pendingOn?: string;
  /** Names the content that will change the expectation when it lands. */
  flips?: string;
  origin: string;
  expect: Expectation;
  note?: string;
}

export interface GradedResponse {
  kind: Kind;
  title: string;
  interpretation: string;
  query: {
    intent: string;
    operation: string;
    measures: string[];
    periods: string[];
    entities: string[];
    topic?: string;
  };
  blocks: GradedBlock[];
  coverage?: { text: string };
  citations: { id: string; title: string }[];
  links: { label: string }[];
  options?: { label: string; question: string }[];
}

export interface GradedColumn {
  label: string;
  unit?: string;
}

export type GradedBlock =
  | { type: 'stat'; label: string; value: number; unit: string; period?: string; status?: string }
  | { type: 'text'; label: string; text: string }
  | { type: 'calc'; label: string; text: string; value?: number; unit?: string }
  | { type: 'table'; label: string; columns: GradedColumn[]; rows: (string | number | null)[][] }
  | { type: 'list'; label: string; items: { text: string }[] };
