// Compares what an extractor found in a publisher's files with data/, and writes it when asked.
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readDataFiles } from '../../src/data/load.ts';
import { date, releaseSchema } from '../../src/data/schema.ts';
import { check, describeProblem, type DataFiles } from '../../src/data/validate.ts';
import { isJump } from '../../src/data/checks/series.ts';
import { formatDate } from '../../src/shared/format.ts';
import { formatPeriod } from '../../src/shared/periods.ts';
import type { Entity } from '../../src/shared/types.ts';
import {
  type Check,
  type ExtractedDocument,
  type ExtractedObservation,
  type ExtractedTable,
  type Extraction,
  type Extractor,
  type InputFile,
} from '../ingest/extractor.ts';
import {
  mergeObservations,
  readSeries,
  readSite,
  replaceFiles,
  updateSite,
  type Change,
} from './import.ts';
import { InputError, mediaTypeOf } from './input-files.ts';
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
  rowReleases?: string[];
  /** "as of 2026-11-01" or "2017-01 to 2021-12". */
  snapshot: string;
  /** What it replaces. Absent for the first rows of a table. */
  before?: string;
  /** Each row that is new, gone or different, in words. */
  rows: string[];
  size: number;
}

/** What an older file would undo. data/ keeps what the newer files gave. */
export interface OlderFile {
  name: string;
  /** The releases that data/ already has figures from. */
  newer: string[];
  /** The months that would change, such as "gas 2025-02". */
  figures: string[];
  tables: string[];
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
  older: OlderFile[];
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
  if (reason !== undefined && reason.trim().split(/\s+/).length < 3)
    report('--reason should say in a few words why the figures change, because readers see it');

  const { releases, known, listed } = identify(documents, files, options, report);
  const older = new Map<string, OlderFile>();
  const keep = (document: ExtractedDocument, newer: Entity.Release): OlderFile => {
    const { name } = document.file;
    const own = older.get(name) ?? { name, newer: [], figures: [], tables: [] };
    if (!own.newer.includes(newer.id)) own.newer.push(newer.id);
    older.set(name, own);
    return own;
  };
  /** The newer file that something in data/ is from, if this file is the older one. */
  const newerThan = (document: ExtractedDocument, releaseId: string | undefined) => {
    const own = releases.get(document);
    const now = known.find((release) => release.id === releaseId);
    if (!own || !now || now === own) return undefined;
    // A file that was loaded before has been followed by the one that data/ names now.
    return known.includes(own) || isOlder(own, now) ? now : undefined;
  };

  // Series.
  const listedRows = withoutRepeats(documents, report);
  const found = listedRows.filter(({ series }) => allSeries.some((item) => item.id === series));
  for (const { series } of listedRows)
    if (!Object.hasOwn(files, `series/${series}.json`))
      report(`there is no data/series/${series}.json; write it by hand, without observations`);
  const notes = new Map(options.notes);
  let revised = false;
  const next = found.map(({ document, ...row }) => {
    const key = `${row.series} ${row.period}`;
    const given = notes.get(key);
    notes.delete(key);
    const series = allSeries.find((item) => item.id === row.series);
    const before = series?.observations.find((item) => item.period === row.period);
    const unchanged = before && {
      ...before,
      series: row.series,
      ...(given === undefined ? {} : { note: given }),
    };
    const newer = newerThan(document, before?.release);
    if (unchanged && newer) {
      const isSame = before.value === row.value && before.status === row.status;
      if (!isSame) keep(document, newer).figures.push(key);
      return unchanged;
    }
    if (unchanged && before.value !== null && row.status === 'not_yet_published') {
      report(
        `${key} is ${before.value} in data/ and still to come in ${document.file.name}; a published figure cannot be taken back that way. If the publisher withdrew it, its status is "missing"`,
      );
      return unchanged;
    }
    if (isRevised(before, row)) {
      revised = true;
      if (!reason)
        report(
          `${key} changes from ${before?.value} to ${row.value ?? 'no figure'}; give the reason with --reason`,
        );
    }
    const release = releases.get(document)?.id ?? '';
    const note = given ?? row.note;
    return settle({ ...row, release }, before, { note, reason, unit: series?.unit ?? '' });
  });
  for (const key of notes.keys()) report(`--note names ${key}, which is not in the files`);
  const { changes, changed } = mergeObservations(allSeries, next, (_, message) => report(message));

  // Tables.
  const tables: TableChange[] = [];
  const givenTables = new Map<string, string>();
  for (const document of documents)
    for (const table of document.tables ?? []) {
      const release = releases.get(document) as Entity.Release;
      const path = `tables/${table.table}.json`;
      const other = givenTables.get(path);
      if (other) report(`${other} and ${document.file.name} both give the table ${table.table}`);
      givenTables.set(path, document.file.name);
      const before = files[path] as Partial<Entity.Table> | undefined;
      const newer =
        endOf(table) < endOf(before)
          ? known.find((item) => item.id === before?.release)
          : endOf(table) === endOf(before)
            ? newerThan(document, before?.release)
            : undefined;
      if (newer) {
        if (!isSameTable(before, table)) keep(document, newer).tables.push(table.table);
        continue;
      }
      const rowReleases = table.rowFiles?.map((file) => {
        const own = documents.find((item) => item.file === file);
        if (!own) throw new Error(`${table.table} names ${file.name}, which has no document`);
        return (releases.get(own) as Entity.Release).id;
      });
      const result = settleTable(table, before, { release, rowReleases, today, reason });
      if (typeof result === 'string') report(result);
      if (typeof result !== 'object') continue;
      if (result.isCorrected) revised = true;
      changed.set(path, result.content);
      tables.push(result.change);
    }

  // A new release is recorded when something in data/ now comes from it.
  const used = new Set([
    ...changes.map(({ after }) => after.release),
    ...tables.flatMap(({ release, rowReleases = [] }) => [release, ...rowReleases]),
  ]);
  let { checkedOn } = site;
  for (const { state, release } of listed)
    if (state === 'new' && release && used.has(release.id)) {
      changed.set(`releases/${release.id}.json`, release);
      if (release.retrievedOn > checkedOn) checkedOn = release.retrievedOn;
    }
  if (reason && !revised && !problems.length)
    report('--reason is not needed, because no published figure changes');
  const nextSite = updateSite(site, checkedOn, changed);
  if (nextSite) changed.set('site.json', nextSite);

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
    older: [...older.values()],
    tables,
    problems: [...new Set(problems)],
    written: [...texts.keys()],
  };
}

async function extract(extractor: Extractor, files: InputFile[]): Promise<Extraction> {
  const seen = new Map<string, string>();
  for (const { sha256, name } of files) {
    const same = seen.get(sha256);
    if (same !== undefined) throw new InputError(`${name} and ${same} are the same file`);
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
  const rowFiles = documents.flatMap(({ tables = [] }) =>
    tables.flatMap((table) => table.rowFiles ?? []),
  );
  const isUsed = ({ file, observations = [], tables = [] }: ExtractedDocument) =>
    observations.length + tables.length > 0 || rowFiles.includes(file);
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
  const isDate = date.safeParse(retrieved).success;
  if (retrieved && !isDate) report(`--retrieved: "${retrieved}" is not a date (YYYY-MM-DD)`);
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
        // A placeholder never reaches data/, because a missing address or day is a problem.
        fileUrl: urls[newFiles.indexOf(file)] ?? 'https://address.invalid/',
        sha256,
        bytes: bytes.length,
        mediaType: mediaTypeOf(bytes),
        retrievedOn: retrieved && isDate ? retrieved : today,
        ...(publisherDate === undefined ? {} : { publisherDate }),
        covers,
        extractor: id,
        ...(notes === undefined ? {} : { notes }),
      };
    }
    releases.set(document, release);
    return { name, sha256, state, release };
  });
  return { releases, known, listed };
}

/** Told by the days the publisher printed, or else by the last months that the files cover. */
const isOlder = (a: Entity.Release, b: Entity.Release): boolean =>
  a.publisherDate && b.publisherDate && a.publisherDate !== b.publisherDate
    ? a.publisherDate < b.publisherDate
    : a.covers.to < b.covers.to;

// ---------- Figures ----------

/**
 * Every month that the files give. Two files with the same months, such as the reports of two
 * months of one year, are reported once and not month by month.
 */
function withoutRepeats(documents: ExtractedDocument[], report: (problem: string) => void) {
  const first = new Map<string, { document: ExtractedDocument; value: number | null }>();
  const shared = new Map<string, string[]>();
  const rows = documents.flatMap((document) =>
    (document.observations ?? []).flatMap((row) => {
      const key = `${row.series} ${row.period}`;
      const other = first.get(key);
      if (!other) first.set(key, { document, value: row.value });
      // Within one file, a month that comes twice is a mistake of the extractor.
      if (!other || other.document === document) return [{ ...row, document }];
      const names = `${other.document.file.name} and ${document.file.name}`;
      const periods = shared.get(names) ?? [];
      if (other.value !== null && row.value !== null) periods.push(row.period);
      shared.set(names, periods);
      return [];
    }),
  );
  for (const [names, periods] of shared) {
    const [from, to] = [periods.toSorted()[0], periods.toSorted().at(-1)];
    const months =
      !from || !to
        ? 'the same months'
        : formatPeriod(from) + (from === to ? '' : ` to ${formatPeriod(to)}`);
    report(`${names} both give ${months}; load the older file first, and then the newer one`);
  }
  return rows;
}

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

/** The last day or month that a table describes. */
const endOf = (table: Pick<Partial<Entity.Table>, 'asOf' | 'covers'> | undefined): string =>
  table?.asOf ?? table?.covers?.to ?? '';

const isSameTable = (
  before: Partial<Entity.Table> | undefined,
  { rows, asOf, covers }: ExtractedTable,
) => isDeepStrictEqual([before?.rows, before?.asOf, before?.covers], [rows, asOf, covers]);

const describeSnapshot = ({ asOf, covers }: Pick<Entity.Table, 'asOf' | 'covers'>) =>
  covers ? `${covers.from} to ${covers.to}` : `as of ${asOf ?? 'no date'}`;

/** The new content of a table. A text is a problem, and undefined means that nothing changes. */
function settleTable(
  { table: id, rows, asOf, covers }: ExtractedTable,
  before: Partial<Entity.Table> | undefined,
  own: {
    release: Entity.Release;
    rowReleases: string[] | undefined;
    today: string;
    reason: string | undefined;
  },
): { content: object; change: TableChange; isCorrected: boolean } | string | undefined {
  if (!before) return `there is no data/tables/${id}.json; write it by hand, with "rows": []`;
  const oldRows = Array.isArray(before.rows) ? before.rows : [];
  const period = { ...(asOf && { asOf }), ...(covers && { covers }) };
  const snapshot = describeSnapshot(period);
  const earlier = oldRows.length ? describeSnapshot(before as Entity.Table) : undefined;
  const differences = compareRows(oldRows, rows);
  const { rowReleases } = own;
  const isSameOrigin = before.release && isDeepStrictEqual(before.rowReleases, rowReleases);
  if (earlier === snapshot && !differences.length && isSameOrigin) return undefined;

  const notes = [...(before.notes ?? [])];
  const isCorrected = earlier === snapshot && differences.length > 0;
  if (isCorrected) {
    if (!own.reason)
      return `the table ${id} changes for the same period; give the reason with --reason`;
    notes.push(`Corrected on ${formatDate(own.today)}. ${own.reason}`);
  }
  const content = { ...before, release: own.release.id };
  delete content.rowReleases;
  delete content.asOf;
  delete content.covers;
  return {
    isCorrected,
    content: Object.assign(content, rowReleases && { rowReleases }, period, {
      notes,
      rows,
      checkedOn: own.release.retrievedOn,
    }),
    change: {
      table: id,
      release: own.release.id,
      ...(rowReleases && { rowReleases }),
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
