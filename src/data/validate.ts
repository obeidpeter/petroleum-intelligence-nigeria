// Checks data/ in two passes: each file against its schema, then the files against each other.
import type { z } from 'zod';
import { checkBalances } from './checks/balances.ts';
import { checkChoices } from './checks/choices.ts';
import { checkDates } from './checks/dates.ts';
import { checkEvents } from './checks/events.ts';
import { checkGuides } from './checks/guides.ts';
import { checkAssets, checkLayers, checkStates } from './checks/map.ts';
import { checkNames } from './checks/names.ts';
import { checkReferences, checkUse, findReferences } from './checks/references.ts';
import { checkReleases } from './checks/releases.ts';
import { checkRoutes } from './checks/routes.ts';
import { checkSeries } from './checks/series.ts';
import type { Folder, Ids, Kind, Parsed, Report } from './checks/shared.ts';
import { checkSources, checkTerms } from './checks/sources.ts';
import { checkTables } from './checks/tables.ts';
import {
  boundariesSchema,
  boundarySchema,
  folders,
  groundSchema,
  lists,
  siteSchema,
  type Data,
} from './schema.ts';

/** The content of each file, by its path in data/. */
export type DataFiles = Record<string, unknown>;

export interface Problem {
  /** The path in data/. */
  file: string;
  /** Empty when the whole file is meant. */
  field: string;
  message: string;
}

export const describeProblem = ({ file, field, message }: Problem): string =>
  `${file}${field && `, ${field}`}: ${message}`;

/** The data files hold something the site must not publish. The message lists every problem. */
export class DataError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(['The data is not valid:', ...problems.map((problem) => `  - ${problem}`)].join('\n'));
    this.name = 'DataError';
    this.problems = problems;
  }
}

const folderNames = Object.keys(folders) as Folder[];
const listNames = Object.keys(lists) as (keyof typeof lists)[];

export interface Checked {
  /** Present when there are no problems. */
  data?: Data;
  problems: Problem[];
  /** Sources and fee rows that no record refers to. They are problems in data/, not in a draft. */
  unused: Problem[];
}

/** The day after today in UTC, because it may be tomorrow already where the editor is. */
const latestDay = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** Checks the files and returns what it found. No check or figure may be dated after `today`. */
export function check(files: DataFiles, today = latestDay()): Checked {
  const problems: Problem[] = [];
  const unused: Problem[] = [];
  const report: Report = (file, field, message) => problems.push({ file, field, message });

  const { data, ids } = parseFiles(files, report);
  const references = findReferences(data);
  // A record that could not be read may be the one that uses a source.
  if (!problems.length)
    checkUse(data, references, (file, field, message) => unused.push({ file, field, message }));

  checkReferences(data, references, ids, report);
  checkNames(data, report);
  checkSources(data, report);
  checkTerms(data, report);
  checkStates(data, report);
  checkLayers(data, report);
  checkAssets(data, report);
  checkRoutes(data, report);
  checkChoices(data, report);
  checkReleases(data, report);
  checkTables(data, report);
  checkGuides(data, report);
  checkEvents(data, report);
  checkSeries(data, ids, report);
  checkDates(data, today, report);
  checkBalances(data, report);

  // Without problems, every single file is present.
  return problems.length ? { problems, unused } : { data: data as Data, problems, unused };
}

/** Returns the checked data. Throws a DataError that lists every problem. */
export function validate(files: DataFiles, today?: string): Data {
  const { data, problems, unused } = check(files, today);
  if (!data || unused.length) throw new DataError([...problems, ...unused].map(describeProblem));
  return data;
}

// ---------- Each file against its schema ----------

const formatPath = (path: PropertyKey[]) =>
  path
    .map((key) => (typeof key === 'number' ? `[${key}]` : `.${String(key)}`))
    .join('')
    .replace(/^\./, '');

/** Returns the checked value, or reports each problem with its field and returns nothing. */
export function parseWith<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
  report: (field: string, message: string) => void,
  path: PropertyKey[] = [],
): z.infer<Schema> | undefined {
  const result = schema.safeParse(value, { reportInput: true });
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    const absent = issue.code === 'invalid_type' && issue.input === undefined;
    report(formatPath([...path, ...issue.path]), absent ? 'is missing' : issue.message);
  }
  return undefined;
}

const idOf = (value: unknown): string | undefined => {
  const id = (value as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? id : undefined;
};

function parseFiles(files: DataFiles, report: Report): { data: Parsed; ids: Ids } {
  const all = [...folderNames, ...listNames];
  const records = Object.fromEntries(all.map((name) => [name, []])) as unknown as Parsed;
  const ids = Object.fromEntries(all.map((name) => [name, new Set()])) as unknown as Ids;
  const unread = new Set(Object.keys(files));

  const parse = <Schema extends z.ZodType>(
    file: string,
    schema: Schema,
    value: unknown,
    path?: PropertyKey[],
  ) => parseWith(schema, value, (field, message) => report(file, field, message), path);
  const parseOne = <Schema extends z.ZodType>(file: string, schema: Schema) => {
    unread.delete(file);
    if (Object.hasOwn(files, file)) return parse(file, schema, files[file]);
    report(file, '', 'the file is missing');
    return undefined;
  };
  const add = (name: Kind, file: string, field: string, value: unknown, record: unknown) => {
    const id = idOf(value);
    if (id !== undefined) {
      if (ids[name].has(id)) report(file, field, `the id "${id}" is used twice in ${name}`);
      ids[name].add(id);
    }
    if (record) (records[name] as unknown[]).push(record);
  };

  const site = parseOne('site.json', siteSchema);
  const boundary = parseOne('geo/boundary.json', boundarySchema);
  const boundaries = boundary && parseOne(`geo/${boundary.localFile}`, boundariesSchema);
  const ground = parseOne('geo/ground.json', groundSchema);
  if (!boundary)
    for (const file of unread) if (/^geo\/[^/]+\.geojson$/.test(file)) unread.delete(file);

  for (const name of listNames) {
    const file = `${name}.json`;
    const values = files[file];
    unread.delete(file);
    if (!Array.isArray(values)) {
      report(file, '', values === undefined ? 'the file is missing' : 'is not a list');
      continue;
    }
    values.forEach((value: unknown, index) =>
      add(name, file, `[${index}].id`, value, parse(file, lists[name], value, [index])),
    );
  }

  for (const file of [...unread].sort()) {
    const [, folder, id] = /^([a-z]+)\/([^/]+)\.json$/.exec(file) ?? [];
    const name = folderNames.find((item) => item === folder);
    if (!name) {
      report(file, '', 'data/ has no place for this file');
      continue;
    }
    const value = files[file];
    const own = idOf(value);
    if (own !== undefined && own !== id)
      report(file, 'id', `is "${own}", which differs from the name of the file`);
    add(name, file, 'id', value, parse(file, folders[name], value));
  }

  const data: Parsed = { ...records };
  if (site) data.site = site;
  if (boundary) data.boundary = boundary;
  if (boundaries) data.boundaries = boundaries;
  if (ground) data.ground = ground;
  return { data, ids };
}
