// What an extractor is, and the helpers that extractors share. docs/refresh.md explains how to add
// one: a folder here with an index.ts whose default export is an Extractor.
import { monthNames } from '../../src/shared/periods.ts';
import { isWithin } from '../../src/shared/tolerance.ts';
import type { Entity } from '../../src/shared/types.ts';

/** A file of a publisher, given on the command line. */
export interface InputFile {
  /** For messages. Never read a month or a year from it: publishers name files wrongly. */
  name: string;
  bytes: Buffer;
  sha256: string;
}

export interface Extractor {
  /** What it reads: "NUPRC rig counts, yearly workbook". */
  title: string;
  /**
   * Reads all the files of one run, so that it can also compare them. It makes no requests, and
   * throws a LayoutError when a file is not laid out as expected.
   */
  read(files: readonly InputFile[]): Extraction | Promise<Extraction>;
}

export interface Extraction {
  /** What each file gave. A file that only confirms the others gives no figures. */
  documents: ExtractedDocument[];
  /** What was compared. At least one, because figures that nothing confirms are not loaded. */
  checks: Check[];
}

export interface ExtractedDocument {
  file: InputFile;
  /**
   * Becomes the release record of a new file. The command adds the address, the size and so on. Give
   * publisherDate when the file prints it: it tells which of two files is newer.
   */
  release: Pick<Entity.Release, 'id' | 'source' | 'title' | 'covers' | 'publisherDate' | 'notes'>;
  /** Every month the file lists, also those without a figure. */
  observations?: ExtractedObservation[];
  tables?: ExtractedTable[];
}

/** The command adds the release, and the reason when a figure changes. */
export type ExtractedObservation = Omit<Entity.Observation, 'release'> & {
  /** The name of a file in data/series/. */
  series: string;
};

export interface ExtractedTable extends Pick<Entity.Table, 'rows' | 'asOf' | 'covers'> {
  /** The name of a file in data/tables/, which also has the columns. */
  table: string;
  /**
   * More files that gave some of the months, such as those of earlier years. Each needs an entry in
   * documents, for its release record.
   */
  otherFiles?: InputFile[];
}

export interface Check {
  /** "Crude oil + condensate = total" */
  name: string;
  /** How many pairs of figures were compared. */
  compared: number;
  /** The largest difference, where it was, and what is allowed. */
  difference: number;
  at: string;
  allowed: number;
  unit: string;
  ok: boolean;
  /** Known differences that were left out, with the reason. */
  exceptions: string[];
}

/** The file is not laid out the way the extractor knows. */
export class LayoutError extends Error {
  override name = 'LayoutError';
}

/** Stops with a message when something about the layout is not as expected. */
export function expectLayout(condition: unknown, message: string): asserts condition {
  if (!condition) throw new LayoutError(message);
}

/** Reads each file, and puts the name of the file in front of what is wrong with it. */
export const readEach = <Result>(
  files: readonly InputFile[],
  read: (file: InputFile) => Result | Promise<Result>,
): Promise<Result[]> =>
  Promise.all(
    files.map(async (file) => {
      try {
        return await read(file);
      } catch (error) {
        if (error instanceof TypeError) throw error; // A mistake in the extractor.
        throw new LayoutError(`${file.name}: ${(error as Error).message}`, { cause: error });
      }
    }),
  );

/** Compares headings without regard to case, spaces and line breaks. */
export function expectHeadings(
  found: readonly (string | undefined)[],
  expected: readonly string[],
  where: string,
): void {
  const plain = (text = '') => text.replace(/\s+/g, '').toUpperCase();
  expectLayout(
    found.length === expected.length,
    `${where}: expected ${expected.length} columns (${expected.join(' | ')}) and found ${found.length} (${found.join(' | ')})`,
  );
  expected.forEach((heading, index) =>
    expectLayout(
      plain(found[index]) === plain(heading),
      `${where}: column ${index + 1} is "${found[index] ?? ''}", not "${heading}"`,
    ),
  );
}

/**
 * The number that a publisher printed: "5 ,892,185", "1,234.50", "7.10%" or "(0.21)" for a negative
 * one. Anything else is an error, "-" too: whether a dash means zero or no figure depends on the
 * file, so the extractor has to decide that.
 */
export function readNumber(printed: string, where: string): number {
  const text = printed.replace(/\s/g, '');
  const [, open, number, close] =
    /^(\(?)(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)%?(\)?)$/.exec(text) ?? [];
  expectLayout(
    number !== undefined && Boolean(open) === Boolean(close),
    `${where}: "${printed}" is not a number`,
  );
  const value = Number(number.replaceAll(',', ''));
  // A bracketed zero is a zero, and not the "minus zero" of JavaScript.
  return open && value !== 0 ? -value : value;
}

/** 1 for "January", "JAN", "jan." and " JANUARY ". Undefined when the text is no month. */
export function readMonth(printed: string): number | undefined {
  const text = printed.trim().replace(/\.$/, '').toLowerCase();
  const index = monthNames.findIndex(
    (name) => text.length >= 3 && name.toLowerCase().startsWith(text),
  );
  return index < 0 ? undefined : index + 1;
}

/** Takes away the noise that arithmetic adds to decimals. Use the digits of the source. */
export const roundTo = (value: number, digits: number): number => Number(value.toFixed(digits));

/** Two figures that should be equal, and where they are, such as "2026-10". */
export interface Pair {
  at: string;
  found: number;
  expected: number;
}

/**
 * Compares pairs of figures. An exception names a pair that is known to differ, with the reason. It
 * fails the check when the pair is absent or no longer differs, so that no exception outlives its
 * cause.
 */
export function compare(
  name: string,
  pairs: readonly Pair[],
  allowed: number,
  { unit, except = {} }: { unit: string; except?: Record<string, string> },
): Check {
  let worst: { at: string; difference: number } = { at: '', difference: 0 };
  let ok = pairs.length > 0;
  let compared = 0;
  const exceptions: string[] = [];
  for (const { at, found, expected } of pairs) {
    const difference = roundTo(Math.abs(found - expected), 9);
    const reason = Object.hasOwn(except, at) ? except[at] : undefined;
    if (reason !== undefined) {
      const differs = !isWithin(found, expected, allowed);
      exceptions.push(`${at}: ${differs ? `${difference} apart. ${reason}` : 'no longer differs'}`);
      ok &&= differs;
      continue;
    }
    compared++;
    if (difference >= worst.difference) worst = { at, difference };
    ok &&= isWithin(found, expected, allowed);
  }
  for (const at of Object.keys(except))
    if (!pairs.some((pair) => pair.at === at)) {
      exceptions.push(`${at}: is not among the figures`);
      ok = false;
    }
  return { name, compared, ...worst, allowed, unit, ok, exceptions };
}
