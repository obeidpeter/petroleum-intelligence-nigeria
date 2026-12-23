import type { Answer } from '../../../shared/types.ts';

/** The text of the briefing the assistant offers for download. */
export const answerText = (answer: Answer): string =>
  [
    answer.title,
    ...answer.lines.map((line) => `${line.type} — ${line.text}`),
    ...answer.sources.map((source) => `${source.title} · ${source.period}\n${source.url}`),
  ].join('\n\n');
