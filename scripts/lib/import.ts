import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { z } from 'zod';
import { readDataFiles } from '../../src/data/load.ts';
import { date, id, observationSchema } from '../../src/data/schema.ts';
import { DataError, parseWith, validate } from '../../src/data/validate.ts';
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
  const { site, series: allSeries } = validate(files);

  const problems: string[] = [];
  const report = (field: string, message: string) =>
    problems.push(`reviewed file${field && `, ${field}`}: ${message}`);
  const update = parseWith(updateSchema, input, report);
  if (!update) throw new DataError(problems);
  if (update.checkedOn < site.checkedOn)
    report('checkedOn', `is before the last check on ${site.checkedOn}`);

  const changes: Change[] = [];
  const seen = new Set<string>();
  update.observations.forEach(({ series: seriesId, ...next }, index) => {
    const field = `observations[${index}]`;
    const series = allSeries.find((item) => item.id === seriesId);
    if (!series) return report(`${field}.series`, `unknown series "${seriesId}"`);
    const key = `${seriesId} ${next.period}`;
    if (seen.has(key)) return report(field, `${key} is listed twice`);
    seen.add(key);

    const before = series.observations.find((row) => row.period === next.period);
    const revised = before !== undefined && before.value !== null && before.value !== next.value;
    if (revised && !next.revisionNote)
      return report(
        `${field}.revisionNote`,
        `${key} changes from ${before.value} to ${next.value}; give the reason`,
      );
    // Notes and the release stay with a figure that has not changed.
    const after = before?.value === next.value ? { ...before, ...next } : next;
    if (JSON.stringify(before) !== JSON.stringify(after))
      changes.push({ series: seriesId, period: next.period, before, after });
  });
  if (problems.length) throw new DataError(problems);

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
  if (update.checkedOn !== site.checkedOn)
    changed.set('site.json', { ...site, checkedOn: update.checkedOn });
  validate({ ...files, ...Object.fromEntries(changed) });

  const texts = new Map<string, string>();
  for (const [path, record] of changed)
    texts.set(path, await toJsonFile(record, join(folder, path)));
  await replaceFiles(folder, texts);
  return {
    checkedOn: { before: site.checkedOn, after: update.checkedOn },
    changes,
    unchanged: update.observations.length - changes.length,
    written: [...texts.keys()],
  };
}

/** Replaces all the files or none. After a failure the folder is as it was. */
export async function replaceFiles(folder: string, texts: Map<string, string>): Promise<void> {
  const temporary = (path: string) =>
    join(folder, dirname(path), `.${basename(path)}.${process.pid}.tmp`);
  const replaced = new Map<string, Buffer>();
  try {
    for (const [path, text] of texts) await writeFile(temporary(path), text, { flag: 'wx' });
    for (const path of texts.keys()) {
      const original = await readFile(join(folder, path));
      await rename(temporary(path), join(folder, path));
      replaced.set(path, original);
    }
  } catch (error) {
    for (const [path, original] of replaced) await writeFile(join(folder, path), original);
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
