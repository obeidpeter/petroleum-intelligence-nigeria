import type { Answer, AnswerLine, AnswerSource, Dataset, Source } from '../../shared/types.ts';

export interface Question {
  data: Dataset;
  /** The question in lower case with straight quotes. */
  q: string;
  /** Set for a reviewer only. */
  reviewerRecord: string | undefined;
}

/** Returns nothing when the question is not one this intent answers. */
export type LegacyIntent = (question: Question) => Answer | undefined;

export const response = (
  title: string,
  lines: AnswerLine[],
  sources: AnswerSource[] = [],
  extra: Omit<Answer, 'title' | 'lines' | 'sources'> = {},
): Answer => ({ title, lines, sources, ...extra });

export const line = (type: string, text: string): AnswerLine => ({ type, text });

// The build checks that every source named in the data exists.
export const cite = (data: Dataset, id: string, period: string) => ({
  ...(data.sources[id] as Source),
  period,
});
