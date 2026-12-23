// Compares what an extractor found in a publisher's files with data/, and writes it when asked.
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readDataFiles } from '../../src/data/load.ts';
import { date, releaseSchema } from '../../src/data/schema.ts';
import { check, describeProblem, type DataFiles } from '../../src/data/validate.ts';
import { isJump } from '../../src/data/checks/series.ts';
import { formatDate } from '../../src/shared/format.ts';
import type { Entity } from '../../src/shared/types.ts';
import {
  LayoutError,
  type Check,
  type ExtractedDocument,
  type ExtractedObservation,
  type ExtractedTable,
  type Extraction,
  type Extractor,
  type InputFile,
} from '../ingest/extractor.ts';
import { mergeObservations, readSeries, readSite, replaceFiles, type Change } from './import.ts';
import { toJsonFile } from './json.ts';

export interface IngestOptions {
  /** The folder with the data files. */
  folder: string;
  /** The name of the extractor's folder in scripts/ingest/. */
  id: string;
  extractor: Extractor;
  files: InputFile[];
  /** The address of each file that is new, in the order of the files. */
  urls?: string[] | undefined;
  /** The day on which the new files were downloaded. */
  retrieved?: string | undefined;
  /** Why the publisher changed a figure. Readers see it next to the figure. */
  reason?: string | undefined;
  /** Explanations of unusual figures, by "<series> <month>". */
  notes?: ReadonlyMap<string, string> | undefined;
  /** The date of today. */
  today: string;
  write?: boolean | undefined;
}

export interface IngestedFile extends Pick<InputFile, 'name' | 'sha256'> {
  /** checked: no figure comes from it. */
  state: 'known' | 'new' | 'checked';
  release?: Entity.Release;
}

export interface FigureChange extends Change {
  /** How far the figure is from the one before it: 0.1 is 10% more. */
  step?: number;
  /** The step is so large that a note has to explain it. */
  isJump?: true;
}

export interface TableChange {
  table: string;
  release: string;
  /** "as of 2026-11-01" or "2017-01 to 2021-12". */
  snapshot: string;
  /** What it replaces. Absent for the first rows of a table. */
  before?: string;
  /** Each row that is new, gone or different, in words. */
  rows: string[];
  size: number;
}

export interface IngestResult {
  title: string;
  files: IngestedFile[];
  checks: Check[];
  changes: FigureChange[];
  /** The figures that are the same as before. */
  unchanged: number;
  /** Figures in data/ that an earlier file gave and that these files no longer have. */
  vanished: { series: string; period: string; value: number }[];
  tables: TableChange[];
  /** Everything that has to be solved before the figures can be written. */
  problems: string[];
  /** The files that were written. */
  written: string[];
}

export async function ingest(options: IngestOptions): Promise<IngestResult> {
  const { folder, id, extractor, today, reason } = options;
  const problems: string[] = [];
  const report = (problem: string) => problems.push(problem);

  const files = await readDataFiles(folder);
  const site = readSite(files);
  const allSeries = readSeries(files, report);
  const { documents, checks } = await extract(extractor, options.files);
  if (!checks.length) report('the extractor compared nothing, so nothing confirms the figures');
  for (const { name, ok } of checks) if (!ok) report(`a check failed: ${name}`);
  if (reason !== undefined && !reason.trim()) report('--reason is empty');

  const { releases, listed } = identify(documents, files, options, report);

  // Series.
  const listedRows = documents.flatMap((document) =>
    (document.observations ?? []).map((row) => ({
      ...row,
      release: releases.get(document)?.id ?? '',
    })),
  );
  const found = listedRows.filter(({ series }) => allSeries.some((item) => item.id === series));
  for (const { series } of listedRows)
    if (!Object.hasOwn(files, `series/${series}.json`))
      report(`there is no data/series/${series}.json; write it by hand, without observations`);
  const notes = new Map(options.notes);
  const next = found.map((row) => {
    const key = `${row.series} ${row.period}`;
    const note = notes.get(key) ?? row.note;
    notes.delete(key);
    const series = allSeries.find((item) => item.id === row.series);
    const before = series?.observations.find((item) => item.period === row.period);
    if (isRevised(before, row) && !reason)
      report(
        `${key} changes from ${before?.value} to ${row.value ?? 'no figure'}; give the reason with --reason`,
      );
    return settle(row, before, { note, reason, unit: series?.unit ?? '' });
  });
  for (const key of notes.keys()) report(`--note names ${key}, which is not in the files`);
  const { changes, changed } = mergeObservations(allSeries, next, (_, message) => report(message));

  // Tables.
  const tables: TableChange[] = [];
  for (const document of documents)
    for (const table of document.tables ?? []) {
      const release = releases.get(document) as Entity.Release;
      const path = `tables/${table.table}.json`;
      if (changed.has(path)) report(`the table ${table.table} is given twice`);
      const own = { release, today, reason };
      const result = settleTable(table, files[path] as Partial<Entity.Table> | undefined, own);
      if (typeof result === 'string') report(result);
      if (typeof result !== 'object') continue;
      changed.set(path, result.content);
      tables.push(result.change);
    }

  // A new release is recorded when something in data/ now comes from it.
  const used = new Set([
    ...changes.map(({ after }) => after.release),
    ...tables.map(({ release }) => release),
  ]);
  for (const { state, release } of listed)
    if (state === 'new' && release && used.has(release.id))
      changed.set(`releases/${release.id}.json`, release);
  const { retrieved = '' } = options;
  if (changed.size && retrieved > site.checkedOn)
    changed.set('site.json', { ...site, checkedOn: retrieved });

  const after = check({ ...files, ...Object.fromEntries(changed) });
  problems.push(...[...after.problems, ...after.unused].map(describeProblem));

  const texts = new Map<string, string>();
  if (options.write && !problems.length)
    for (const [path, record] of changed)
      texts.set(path, await toJsonFile(record, join(folder, path)));
  await replaceFiles(folder, texts);
  return {
    title: extractor.title,
    files: listed,
    checks,
    changes: changes.map((change) => ({ ...change, ...measureStep(change, changed) })),
    unchanged: next.length - changes.length,
    vanished: findVanished(id, allSeries, files, documents, found),
    tables,
    problems: [...new Set(problems)],
    written: [...texts.keys()],
  };
}

/** A file as an extractor receives it. */
export const toInputFile = (name: string, bytes: Buffer): InputFile => ({
  name,
  bytes,
  sha256: createHash('sha256').update(bytes).digest('hex'),
});

async function extract(extractor: Extractor, files: InputFile[]): Promise<Extraction> {
  const seen = new Map<string, string>();
  for (const { sha256, name } of files) {
    const same = seen.get(sha256);
    if (same !== undefined) throw new LayoutError(`${name} and ${same} are the same file`);
    seen.set(sha256, name);
  }
  return extractor.read(files);
}

// ---------- Releases ----------

/** Finds the release record of each file by its checksum, or makes one for a file that is new. */
function identify(
  documents: ExtractedDocument[],
  files: DataFiles,
  { id, files: inputs, urls = [], retrieved, today }: IngestOptions,
  report: (problem: string) => void,
) {
  for (const { file, release } of documents)
    if (!inputs.includes(file)) throw new Error(`${release.id} names a file that was not given`);
  const known = Object.entries(files).flatMap(([path, content]) =>
    path.startsWith('releases/') ? (releaseSchema.safeParse(content).data ?? []) : [],
  );
  const taken = new Set(known.map((release) => release.id));
  const releases = new Map<ExtractedDocument, Entity.Release>();
  const isUsed = ({ observations = [], tables = [] }: ExtractedDocument) =>
    observations.length + tables.length > 0;
  const isKnown = ({ sha256 }: InputFile) => known.some((release) => release.sha256 === sha256);
  const newFiles = inputs.filter(
    (file) => !isKnown(file) && documents.some((item) => item.file === file && isUsed(item)),
  );

  if (urls.length !== newFiles.length)
    report(
      newFiles.length
        ? `give --url once for each new file, in this order: ${newFiles.map(({ name }) => name).join(', ')}`
        : '--url is not needed, because no file is new',
    );
  if (newFiles.length && !retrieved) report('give the day the files were downloaded: --retrieved');
  if (retrieved && !date.safeParse(retrieved).success)
    report(`--retrieved: "${retrieved}" is not a date (YYYY-MM-DD)`);
  else if (retrieved && retrieved > today) report(`--retrieved: ${retrieved} is still to come`);

  const listed = inputs.map((file): IngestedFile => {
    const { name, sha256, bytes } = file;
    const own = documents.filter((document) => document.file === file && isUsed(document));
    const [document] = own;
    if (!document) return { name, sha256, state: 'checked' };
    if (own.length > 1) report(`the extractor gives ${name} twice`);
    let release = known.find((item) => item.sha256 === sha256);
    const state = release ? 'known' : 'new';
    if (release && release.extractor !== id)
      report(`${name} was loaded by the extractor "${release.extractor}" (${release.id})`);
    if (!release) {
      const { id: wanted, source, title, covers, publisherDate, notes } = document.release;
      let free = wanted;
      for (let count = 2; taken.has(free); count++) free = `${wanted}-${count}`;
      taken.add(free);
      release = {
        id: free,
        source,
        title,
        // The placeholder never reaches data/, because the missing address is a problem.
        fileUrl: urls[newFiles.indexOf(file)] ?? 'https://address.invalid/',
        sha256,
        bytes: bytes.length,
        mediaType: mediaTypeOf(bytes),
        retrievedOn: retrieved ?? today,
        ...(publisherDate === undefined ? {} : { publisherDate }),
        covers,
        extractor: id,
        ...(notes === undefined ? {} : { notes }),
      };
    }
    releases.set(document, release);
    return { name, sha256, state, release };
  });
  return { releases, listed };
}

/** Told from the first bytes, because the names and the headers of publishers are unreliable. */
function mediaTypeOf(bytes: Buffer): string {
  const start = bytes.subarray(0, 200).toString('latin1');
  if (start.startsWith('%PDF-')) return 'application/pdf';
  if (start.startsWith('PK'))
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (/^\s*[{[]/.test(start)) return 'application/json';
  if (/^\s*<(!doctype html|html)/i.test(start)) return 'text/html';
  return start.includes('\0') ? 'application/octet-stream' : 'text/plain';
}

// ---------- Figures ----------

/** With separators and every decimal: "1,483.95". */
export const showFigure = (value: number): string =>
  value.toLocaleString('en', { maximumFractionDigits: 12 });

const isRevised = (
  before: Entity.Observation | undefined,
  next: Pick<Entity.Observation, 'value'>,
): boolean => typeof before?.value === 'number' && before.value !== next.value;

/** What data/ will hold for a month, from the figure in the file and what it holds now. */
function settle(
  {
    series,
    period,
    value,
    status,
    release,
    revisionNote,
  }: ExtractedObservation & { release: string },
  before: Entity.Observation | undefined,
  { note, reason, unit }: { note: string | undefined; reason: string | undefined; unit: string },
): Entity.Observation & { series: string } {
  const explain = (own: string | undefined, revision: string | undefined) => ({
    ...(own === undefined ? {} : { note: own }),
    ...(revision === undefined ? {} : { revisionNote: revision }),
  });
  if (before && isRevised(before, { value })) {
    // After several revisions, readers still want to know the first figure.
    const first =
      /^First published as \S+ .+?\. /.exec(before.revisionNote ?? '')?.[0] ??
      `First published as ${showFigure(before.value ?? 0)} ${unit}. `;
    return {
      series,
      period,
      value,
      // A provisional figure may change and still be provisional.
      status: status === 'reported' ? 'revised' : status,
      ...(value === null ? {} : { release }),
      ...explain(note ?? before.note, `${first}${reason ?? ''}`.trim()),
    };
  }
  // A month without a figure names no release, because no file speaks of it.
  if (value === null) return { series, period, value, status, ...explain(note, revisionNote) };
  if (before?.value !== value)
    return { series, period, value, status, release, ...explain(note, revisionNote) };
  // The publisher prints the final figure. That it was revised once is recorded here only.
  const same = before.status === 'revised' && status === 'reported' ? 'revised' : status;
  return {
    series,
    period,
    value,
    status: same,
    release: same === before.status ? (before.release ?? release) : release,
    ...explain(note ?? before.note, revisionNote ?? before.revisionNote),
  };
}

/** Compares a figure with the last one before it, once the changes are made. */
function measureStep({ series: id, period, after }: Change, changed: Map<string, object>) {
  const series = changed.get(`series/${id}.json`) as Entity.Series;
  const { value } = after;
  const before = series.observations.findLast((row) => row.period < period && row.value !== null);
  if (value === null || !before?.value) return {};
  return {
    step: value / before.value - 1,
    ...(isJump(series, value, before.value) ? { isJump: true as const } : {}),
  };
}

/** Figures of this extractor in data/, for months these files cover, that the files do not give. */
function findVanished(
  id: string,
  allSeries: Entity.Series[],
  files: DataFiles,
  documents: ExtractedDocument[],
  found: ExtractedObservation[],
) {
  const own = new Set(
    Object.values(files as Record<string, Partial<Entity.Release>>)
      .filter(({ extractor }) => extractor === id)
      .map((release) => release.id),
  );
  const given = new Set(found.map(({ series, period }) => `${series} ${period}`));
  const isCovered = (period: string) =>
    documents.some(
      ({ observations, release: { covers } }) =>
        observations?.length && covers.from <= period && period <= covers.to,
    );
  return allSeries.flatMap((series) =>
    series.observations.flatMap(({ period, value, release }) =>
      value !== null &&
      own.has(release) &&
      isCovered(period) &&
      !given.has(`${series.id} ${period}`)
        ? [{ series: series.id, period, value }]
        : [],
    ),
  );
}

// ---------- Tables ----------

const describeSnapshot = ({ asOf, covers }: Pick<Entity.Table, 'asOf' | 'covers'>) =>
  covers ? `${covers.from} to ${covers.to}` : `as of ${asOf ?? 'no date'}`;

/** The new content of a table. A text is a problem, and undefined means that nothing changes. */
function settleTable(
  { table: id, rows, asOf, covers }: ExtractedTable,
  before: Partial<Entity.Table> | undefined,
  own: { release: Entity.Release; today: string; reason: string | undefined },
): { content: object; change: TableChange } | string | undefined {
  if (!before) return `there is no data/tables/${id}.json; write it by hand, with "rows": []`;
  const oldRows = Array.isArray(before.rows) ? before.rows : [];
  const period = { ...(asOf && { asOf }), ...(covers && { covers }) };
  const snapshot = describeSnapshot(period);
  const earlier = oldRows.length ? describeSnapshot(before as Entity.Table) : undefined;
  const differences = compareRows(oldRows, rows);
  const isSame = earlier === snapshot && !differences.length;
  if (isSame && before.release) return undefined;

  const notes = [...(before.notes ?? [])];
  if (earlier === snapshot && !isSame) {
    if (!own.reason)
      return `the table ${id} changes for the same period; give the reason with --reason`;
    notes.push(`Corrected on ${formatDate(own.today)}. ${own.reason}`);
  }
  const content = { ...before, release: own.release.id };
  delete content.asOf;
  delete content.covers;
  return {
    content: Object.assign(content, period, { notes, rows, checkedOn: own.release.retrievedOn }),
    change: {
      table: id,
      release: own.release.id,
      snapshot,
      ...(earlier && { before: earlier }),
      rows: differences,
      size: rows.length,
    },
  };
}

type Row = Entity.Table['rows'][number];

/** Rows are the same row when their first cell is equal. */
function compareRows(before: Row[], after: Row[]): string[] {
  const show = (cells: Row) => cells.map((cell) => cell ?? 'no figure').join(' | ');
  const old = new Map(before.map(([name, ...cells]) => [name, cells]));
  const lines = after.flatMap(([name, ...cells]) => {
    const earlier = old.get(name ?? null);
    old.delete(name ?? null);
    if (!earlier) return before.length ? [`${name}: new, ${show(cells)}`] : [];
    return show(earlier) === show(cells) ? [] : [`${name}: ${show(earlier)} -> ${show(cells)}`];
  });
  return [...lines, ...[...old].map(([name, cells]) => `${name}: gone, was ${show(cells)}`)];
}
