import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { readDataFiles } from '../../src/data/load.ts';
import { date, id, observationSchema, seriesSchema, siteSchema } from '../../src/data/schema.ts';
import {
  DataError,
  describeProblem,
  parseWith,
  validate,
  type DataFiles,
} from '../../src/data/validate.ts';
import { comparePeriods } from '../../src/shared/periods.ts';
import type { Entity } from '../../src/shared/types.ts';
import { toJsonFile } from './json.ts';

/** The reviewed file: the day of the check, and one entry per month and series. */
const updateSchema = z.strictObject({
  checkedOn: date,
  observations: z.array(observationSchema.safeExtend({ series: id })).min(1, 'holds no figures'),
});

export interface Change {
  series: string;
  period: string;
  before: Entity.Observation | undefined;
  after: Entity.Observation;
}

export interface ImportResult {
  checkedOn: { before: string; after: string };
  /** Months that were added or differ from before. */
  changes: Change[];
  /** Months that the data already held in the same form. */
  unchanged: number;
  /** The files that were written, by their path in the data folder. */
  written: string[];
}

/**
 * Adds the figures to the data folder. Everything is checked in memory first. A problem throws a
 * DataError and changes no file.
 */
export async function importObservations(folder: string, input: unknown): Promise<ImportResult> {
  const files = await readDataFiles(folder);
  const site = readSite(files);
  const problems: string[] = [];
  const allSeries = readSeries(files, (problem) => problems.push(problem));
  const report = (field: string, message: string) =>
    problems.push(`reviewed file${field && `, ${field}`}: ${message}`);
  const update = parseWith(updateSchema, input, report);
  if (!update) throw new DataError(problems);
  if (update.checkedOn < site.checkedOn)
    report('checkedOn', `is before the last check on ${site.checkedOn}`);

  const { changes, unchanged, changed } = mergeObservations(allSeries, update.observations, report);
  if (problems.length) throw new DataError(problems);

  const nextSite = updateSite(site, update.checkedOn, changed);
  if (nextSite) changed.set('site.json', nextSite);
  validate({ ...files, ...Object.fromEntries(changed) });

  const texts = new Map<string, string>();
  for (const [path, record] of changed)
    texts.set(path, await toJsonFile(record, join(folder, path)));
  await replaceFiles(folder, texts);
  return {
    checkedOn: { before: site.checkedOn, after: update.checkedOn },
    changes,
    unchanged,
    written: [...texts.keys()],
  };
}

/** The site file. Throws a DataError with every problem in data/ when it cannot be read. */
export const readSite = (files: DataFiles): Entity.Site =>
  siteSchema.safeParse(files['site.json']).data ?? validate(files).site;

/**
 * The site file after the change, or undefined when it stays the same. A series whose figures all
 * name a release now goes off the list of those that wait for one.
 */
export function updateSite(
  site: Entity.Site,
  checkedOn: string,
  changed: ReadonlyMap<string, object>,
): Entity.Site | undefined {
  const { awaitingRelease = [], ...others } = site;
  const waiting = awaitingRelease.filter((id) => {
    const series = changed.get(`series/${id}.json`) as Entity.Series | undefined;
    return !series || series.observations.some((row) => row.value !== null && !row.release);
  });
  if (checkedOn === site.checkedOn && waiting.length === awaitingRelease.length) return undefined;
  return { ...others, checkedOn, ...(waiting.length ? { awaitingRelease: waiting } : {}) };
}

/**
 * Every series, also a new one whose figures are still to come. A series with another fault is
 * reported and left out.
 */
export function readSeries(files: DataFiles, report: (problem: string) => void): Entity.Series[] {
  return Object.entries(files).flatMap(([file, content]) => {
    if (!file.startsWith('series/')) return [];
    const series = parseWith(
      seriesSchema,
      { observations: [], ...(content as object) },
      (field, message) => report(describeProblem({ file, field, message })),
    );
    return series ? [series] : [];
  });
}

/** The last month with a figure of each series, in data/ and among the new ones. */
function newestFigures(
  allSeries: readonly Entity.Series[],
  observations: readonly (Entity.Observation & { series: string })[],
): Map<string, string> {
  const newest = new Map<string, string>();
  const rows = allSeries.flatMap(({ id, observations: own }) =>
    own.map((row) => ({ series: id, ...row })),
  );
  for (const { series, period, value } of [...rows, ...observations])
    if (value !== null && period > (newest.get(series) ?? '')) newest.set(series, period);
  return newest;
}

/**
 * Puts the figures into their series, in order of month. Gives the months that differ from before,
 * and the series they belong to by path. A month that was still to come when its file was made has
 * been skipped once a later one has a figure.
 */
export function mergeObservations(
  allSeries: readonly Entity.Series[],
  observations: readonly (Entity.Observation & { series: string })[],
  report: (field: string, message: string) => void,
): { changes: Change[]; unchanged: number; changed: Map<string, object> } {
  const changes: Change[] = [];
  let unchanged = 0;
  const seen = new Set<string>();
  const newest = newestFigures(allSeries, observations);
  const isSkipped = (id: string, { period, status }: Entity.Observation) =>
    status === 'not_yet_published' && period < (newest.get(id) ?? '');
  observations.forEach(({ series: seriesId, ...given }, index) => {
    const field = `observations[${index}]`;
    const series = allSeries.find((item) => item.id === seriesId);
    if (!series) return report(field, `unknown series "${seriesId}"`);
    const key = `${seriesId} ${given.period}`;
    if (seen.has(key)) return report(field, `${key} is listed twice`);
    seen.add(key);

    const next = isSkipped(seriesId, given) ? { ...given, status: 'missing' as const } : given;
    const before = series.observations.find((row) => row.period === next.period);
    const revised = before !== undefined && before.value !== null && before.value !== next.value;
    if (revised && !next.revisionNote)
      return report(
        `${field}.revisionNote`,
        `${key} changes from ${before.value} to ${next.value}; give the reason`,
      );
    // Notes and the release stay with a figure that has not changed.
    const after = before?.value === next.value ? { ...before, ...next } : next;
    if (isDeepStrictEqual(before, after)) unchanged++;
    else changes.push({ series: seriesId, period: next.period, before, after });
  });
  // A month in data/ was still to come, and these figures go past it.
  for (const { id, observations: rows } of allSeries)
    for (const before of rows)
      if (isSkipped(id, before) && !seen.has(`${id} ${before.period}`))
        changes.push({
          ...{ series: id, period: before.period, before },
          after: { ...before, status: 'missing' },
        });

  const changed = new Map<string, object>();
  for (const series of allSeries) {
    const rows = new Map(series.observations.map((row) => [row.period, row]));
    const own = changes.filter((change) => change.series === series.id);
    for (const { period, after } of own) rows.set(period, after);
    if (own.length)
      changed.set(`series/${series.id}.json`, {
        ...series,
        observations: [...rows.values()].sort((a, b) => comparePeriods(a.period, b.period)),
      });
  }
  return { changes, unchanged, changed };
}

/** Replaces or adds all the files or none. After a failure every file is as it was. */
export async function replaceFiles(folder: string, texts: Map<string, string>): Promise<void> {
  const temporary = (path: string) =>
    join(folder, dirname(path), `.${basename(path)}.${process.pid}.tmp`);
  /** The content each file had. Undefined for a file that is new. */
  const replaced = new Map<string, Buffer | undefined>();
  try {
    for (const [path, text] of texts) {
      await mkdir(join(folder, dirname(path)), { recursive: true });
      await writeFile(temporary(path), text, { flag: 'wx' });
    }
    for (const path of texts.keys()) {
      const original = await readFile(join(folder, path)).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      await rename(temporary(path), join(folder, path));
      replaced.set(path, original);
    }
  } catch (error) {
    for (const [path, original] of replaced)
      if (original) await writeFile(join(folder, path), original);
      else await rm(join(folder, path));
    throw error;
  } finally {
    for (const path of texts.keys()) await rm(temporary(path), { force: true });
  }
}

const describe = (row: Entity.Observation | undefined) =>
  row ? `${row.value ?? 'no figure'} (${row.status})` : 'not listed';

export function describeImport({ checkedOn, changes, unchanged, written }: ImportResult): string {
  const lines = changes.map(({ series, period, before, after }) => {
    const reason = after.revisionNote ? `  Reason: ${after.revisionNote}` : '';
    return `${series} ${period}: ${describe(before)} -> ${describe(after)}${reason}`;
  });
  if (checkedOn.before !== checkedOn.after)
    lines.push(`checked on: ${checkedOn.before} -> ${checkedOn.after}`);
  lines.push('', `${changes.length} changed, ${unchanged} already there.`);
  lines.push(written.length ? `Wrote ${written.join(', ')}.` : 'Nothing was written.');
  return lines.join('\n');
}
