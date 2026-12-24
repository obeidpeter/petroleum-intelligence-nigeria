// The months of a chart as the rows of a file.
import { statusWords } from '../../../shared/coverage.ts';
import { citeAll, methodsOf, sourcesFor, type ChartSource } from './citing.ts';
import type { ChartFigures } from './figures.ts';
import { nameFigures } from './words.ts';

/** "Oil and condensate" becomes "oil-and-condensate", for the name of a file. */
export const toFileName = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);

/**
 * Every figure with its status, and at the end the documents and the methods behind the row. A
 * month without a figure has an empty cell, and the status says why.
 */
export function toRows(figures: ChartFigures, sources: readonly ChartSource[]): unknown[][] {
  const { mode, periods, measures } = figures;
  const head = measures.flatMap((measure) => [
    nameFigures(figures, measure),
    `${measure.name}, status`,
  ]);
  return [
    ['Month', ...head, 'Source'],
    ...periods.map((period, index) => {
      const present = measures
        .filter(({ months }) => (months[index]?.value ?? null) !== null)
        .map((measure) => ({ ...measure, months: measure.months.slice(index, index + 1) }));
      const behind = { mode, measures: present };
      return [
        period,
        ...measures.flatMap(({ months, toFile }) => {
          const { value = null, status = 'missing', why } = months[index] ?? {};
          return value === null
            ? [null, why ?? statusWords[status]]
            : [toFile(value), statusWords[status]];
        }),
        [...citeAll(sourcesFor(behind, sources)), ...methodsOf(behind)].join(' '),
      ];
    }),
  ];
}
