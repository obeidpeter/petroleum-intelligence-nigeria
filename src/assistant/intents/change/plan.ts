// What this intent can show, and what a question says about how to show it. read.ts makes a request
// from the question, and the other files make a reply from the request.
import type { SeriesView, Span } from '../../contract.ts';

/** One month, or several that count as one thing: a year, a quarter, "July to November 2026". */
export interface Group {
  /** "June 2026", "2025", "Q2 2026". */
  name: string;
  /** Every month in it, whether published or not. */
  months: readonly string[];
}

export type Plan =
  /** The question leaves open which figure, or which months. */
  | { shape: 'ask'; months: readonly string[]; names: readonly string[] }
  | {
      shape: 'two';
      /** The earlier one, or the average that a month is set against, and the later one. */
      groups: readonly [Group, Group];
      /** The one that "higher than" is said of. */
      subject?: Group;
      /** "Above the average of 2025". */
      isAverage?: true;
    }
  /** "Higher in 2025 than in 2024 every month": two times of equally many months. */
  | { shape: 'each'; groups: readonly [Group, Group]; subject: Group }
  /** Three or more side by side. */
  | { shape: 'many'; groups: readonly Group[] }
  /** "Is it rising": the latest month against the one before it and against a year before. */
  | { shape: 'now' }
  /** Everything from one month to another. */
  | { shape: 'span'; months: readonly string[] }
  /** The change of every month on the one before it or a year before, or the largest of these. */
  | {
      shape: 'steps';
      months: readonly string[];
      largest?: 'up' | 'down' | 'any' | undefined;
      /** "From June to November": the step into June is no part of it. */
      isWithin: boolean;
      /** "Year on year": against the same month a year before. */
      isYearly: boolean;
    };

export type PlanOf<Shape extends Plan['shape']> = Extract<Plan, { shape: Shape }>;

export interface Request {
  plan: Plan;
  /** Which times are meant, where the question does not name them. */
  remark?: string;
  /** Absent when the question does not name one figure. */
  view?: SeriesView | undefined;
  /** The unit that was asked for. */
  unit?: string | undefined;
  /** "Compare" and "higher than" set figures side by side. "Change" and "rise" follow one figure. */
  isCompared: boolean;
  /** The direction in the question. The figures may say otherwise. */
  claim?: 'up' | 'down' | undefined;
  /** "Which was higher, June or July?" The question claims nothing then. */
  which?: 'up' | 'down' | undefined;
  /** "Did it rise?" wants a yes or a no. "How much did it rise?" takes it for granted. */
  isYesNo: boolean;
  /** Asked for in percent. */
  percent: boolean;
  /** "Year-on-year", which most people expect in percent. */
  isRate: boolean;
  /** "Every month" and "each month", which one month can prove wrong. */
  isEvery: boolean;
  chart: boolean;
  total: boolean;
  average: boolean;
  uses: Span[];
  words: number[];
}
