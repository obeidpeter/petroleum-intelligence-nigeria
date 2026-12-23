// Reads a series from data/, for the extractors that compare a publisher's file with one.
import type { Entity } from '../../src/shared/types.ts';
import { expectLayout, type InputFile } from './extractor.ts';

/** The figures of a series in data/, by month. */
export interface DataSeries {
  id: string;
  values: ReadonlyMap<string, number>;
}

/** No publisher's file that the extractors read is a JSON object with observations. */
export function isDataSeries({ bytes }: InputFile): boolean {
  const text = bytes.toString('utf8');
  return text.trimStart().startsWith('{') && text.includes('"observations"');
}

/** Reads one of the series that are expected, each in the unit it must have. */
export function readDataSeries(
  { bytes }: InputFile,
  units: Readonly<Record<string, string>>,
): DataSeries {
  const { id, unit, observations } = JSON.parse(bytes.toString('utf8')) as Partial<Entity.Series>;
  const names = Object.keys(units);
  expectLayout(
    id !== undefined && Object.hasOwn(units, id) && observations,
    names.length === 1
      ? `is not the series ${names[0]}`
      : `is not one of the series ${names.join(' and ')}`,
  );
  expectLayout(unit === units[id], `the series ${id} is in ${unit}, not ${units[id]}`);
  return {
    id,
    values: new Map(
      observations.flatMap(({ period, value }) => (value === null ? [] : [[period, value]])),
    ),
  };
}
