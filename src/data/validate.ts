// Checks data/ in two passes: each file against its schema, then the files against each other.
import type { z } from 'zod';
import { formatNumber } from '../shared/format.ts';
import { distanceTo, isInNigeriaBox, nigeria } from './geometry.ts';
import {
  boundariesSchema,
  boundarySchema,
  folders,
  lists,
  siteSchema,
  type Asset,
  type Data,
  type Route,
  type Series,
} from './schema.ts';

/** The content of each file, by its path in data/. */
export type DataFiles = Record<string, unknown>;

/** The data files hold something the site must not publish. The message lists every problem. */
export class DataError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(['The data is not valid:', ...problems.map((problem) => `  - ${problem}`)].join('\n'));
    this.name = 'DataError';
    this.problems = problems;
  }
}

type Report = (file: string, field: string, message: string) => void;
type Folder = keyof typeof folders;
type List = keyof typeof lists;
type Kind = Folder | List;
type Ids = Record<Kind, Set<string>>;

const folderNames = Object.keys(folders) as Folder[];
const listNames = Object.keys(lists) as List[];

/** Layers and views of the map that an address or a business route may name besides an asset. */
const mapViews = ['all', 'gas'];

/** How far outside its state an onshore record may lie, in degrees. The borders are simplified. */
const borderTolerance = 0.15;
/** A larger change from one published figure to the next needs a note. */
const largestJump = 0.4;

/** Returns the checked data. Throws a DataError that lists every problem. */
export function validate(files: DataFiles): Data {
  const problems: string[] = [];
  const report: Report = (file, field, message) =>
    problems.push(`${file}${field && `, ${field}`}: ${message}`);

  const { data, ids } = parseFiles(files, report);
  checkReferences(data, ids, report);
  checkNames(data, report);
  checkTerms(data, report);
  checkStates(data, report);
  checkLayers(data, report);
  checkAssets(data, report);
  data.routes.forEach((route) => checkRoute(route, report));
  checkSeries(data, ids, report);

  if (problems.length) throw new DataError(problems);
  // Without problems, every single file is present.
  return data as Data;
}

// ---------- Each file against its schema ----------

/** What could be read. A record with a problem is left out, but its id is still known. */
type Parsed = Omit<Data, 'site' | 'boundary' | 'boundaries'> &
  Partial<Pick<Data, 'site' | 'boundary' | 'boundaries'>>;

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
  return { data, ids };
}

// ---------- The files against each other ----------

const fileOf = (folder: Folder, { id }: { id: string }) => `${folder}/${id}.json`;

function checkReferences(data: Parsed, ids: Ids, report: Report) {
  const words: Record<Kind, string> = {
    sources: 'source',
    releases: 'release',
    series: 'series',
    assets: 'asset',
    routes: 'business route',
    fees: 'fee table',
    glossary: 'glossary term',
    guide: 'guide section',
    calendar: 'event',
    blocks: 'block',
    topics: 'topic',
    states: 'state',
    layers: 'layer',
  };
  const refer = (kind: Kind, id: string | undefined, file: string, field: string) => {
    if (id !== undefined && !ids[kind].has(id))
      report(file, field, `unknown ${words[kind]} "${id}"`);
  };
  const isOnMap = (id: string) => ids.assets.has(id) || ids.layers.has(id) || mapViews.includes(id);

  refer('sources', data.boundary?.source, 'geo/boundary.json', 'source');
  for (const release of data.releases)
    refer('sources', release.source, fileOf('releases', release), 'source');
  for (const series of data.series) {
    const file = fileOf('series', series);
    refer('sources', series.source, file, 'source');
    refer('series', series.partOf, file, 'partOf');
    for (const { period, release } of series.observations)
      refer('releases', release, file, `${period}, release`);
  }
  for (const asset of data.assets) {
    const file = fileOf('assets', asset);
    refer('layers', asset.layer, file, 'layer');
    asset.states.forEach((id, index) => refer('states', id, file, `states[${index}]`));
    refer('sources', asset.capacity?.source, file, 'capacity.source');
    asset.evidence.forEach(({ source }, index) =>
      refer('sources', source, file, `evidence[${index}].source`),
    );
    if (ids.layers.has(asset.id) || mapViews.includes(asset.id))
      report(file, 'id', `"${asset.id}" already names a layer or view of the map`);
  }
  for (const route of data.routes) {
    const file = fileOf('routes', route);
    if (!isOnMap(route.atlasTarget))
      report(
        file,
        'atlasTarget',
        `"${route.atlasTarget}" is not an asset, a layer, "all" or "gas"`,
      );
    route.sources.forEach((id, index) => refer('sources', id, file, `sources[${index}]`));
    route.costs.forEach(({ source }, index) =>
      refer('sources', source, file, `costs[${index}].source`),
    );
    route.permits.forEach(({ source, fee }, index) => {
      refer('sources', source, file, `permits[${index}].source`);
      if (!fee) return;
      refer('fees', fee.table, file, `permits[${index}].fee.table`);
      const table = data.fees.find((item) => item.id === fee.table);
      if (table && !table.rows.some((row) => row.id === fee.row))
        report(file, `permits[${index}].fee.row`, `${fee.table} has no row "${fee.row}"`);
    });
  }
  for (const term of data.glossary) {
    const file = fileOf('glossary', term);
    term.sources.forEach((id, index) => refer('sources', id, file, `sources[${index}]`));
    term.related.forEach((id, index) => refer('glossary', id, file, `related[${index}]`));
  }
  for (const section of data.guide)
    section.paragraphs.forEach(({ cites }, paragraph) =>
      cites.forEach(({ source }, index) =>
        refer(
          'sources',
          source,
          fileOf('guide', section),
          `paragraphs[${paragraph}].cites[${index}].source`,
        ),
      ),
    );
  for (const folder of ['fees', 'calendar', 'blocks'] as const)
    for (const record of data[folder])
      refer('sources', record.source, fileOf(folder, record), 'source');
  for (const topic of data.topics)
    topic.nearest.forEach(({ href }, index) => {
      const [, page, id] = /^#([^/]+)\/(.+)$/.exec(href) ?? [];
      const known =
        !id || (page === 'atlas' ? isOnMap(id) : page !== 'founders' || ids.routes.has(id));
      if (!known)
        report(fileOf('topics', topic), `nearest[${index}].href`, `"${href}" leads nowhere`);
    });
}

/** Two records of a kind must not share a name, because the assistant looks records up by name. */
function checkNames(data: Parsed, report: Report) {
  const check = <Item extends { id: string; aliases: string[] }>(
    items: Item[],
    fileFor: (item: Item) => string,
    namesOf: (item: Item) => string[],
  ) => {
    const owners = new Map<string, string>();
    for (const item of items) {
      const file = fileFor(item);
      const aliases = item.aliases.map((alias) => alias.toLowerCase());
      for (const alias of new Set(aliases.filter((name, at) => aliases.indexOf(name) !== at)))
        report(file, 'aliases', `"${alias}" is listed twice`);
      for (const name of new Set([
        ...namesOf(item).map((text) => text.toLowerCase()),
        ...aliases,
      ])) {
        const owner = owners.get(name);
        if (owner !== undefined) report(file, 'aliases', `"${name}" is also a name of ${owner}`);
        owners.set(name, item.id);
      }
    }
  };
  const inFolder = (folder: Folder) => (item: { id: string }) => fileOf(folder, item);
  check(data.series, inFolder('series'), ({ name, shortName }) => [name, shortName]);
  check(data.assets, inFolder('assets'), ({ name }) => [name]);
  check(data.routes, inFolder('routes'), ({ name }) => [name]);
  check(data.glossary, inFolder('glossary'), ({ term }) => [term]);
  check(data.topics, inFolder('topics'), ({ label }) => [label]);
  check(
    data.states,
    ({ id }) => `states.json, ${id}`,
    ({ name, boundaryName }) => [name, boundaryName],
  );
}

/** Figures may only come from sources whose terms allow them. */
function checkTerms(data: Parsed, report: Report) {
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  const allow = (
    policies: string[],
    id: string | undefined,
    file: string,
    field: string,
    what: string,
  ) => {
    const policy = sources.get(id ?? '')?.terms.policy;
    if (policy && !policies.includes(policy))
      report(
        file,
        field,
        `the terms policy of "${id}" is "${policy}", which does not allow ${what}`,
      );
  };
  const figures = ['publish', 'aggregates'];
  for (const release of data.releases)
    allow(figures, release.source, fileOf('releases', release), 'source', 'figures');
  // Every grain a series may have is an aggregate, so both policies allow it.
  for (const series of data.series)
    allow(figures, series.source, fileOf('series', series), 'source', 'figures');
  for (const asset of data.assets)
    allow(figures, asset.capacity?.source, fileOf('assets', asset), 'capacity.source', 'figures');
  for (const route of data.routes)
    route.costs.forEach(({ source }, index) =>
      allow(figures, source, fileOf('routes', route), `costs[${index}].source`, 'figures'),
    );
  for (const folder of ['fees', 'blocks'] as const)
    for (const record of data[folder])
      allow(['publish'], record.source, fileOf(folder, record), 'source', 'single rows');

  const publishers = new Map<string, string>();
  for (const { id, publisher, publisherId } of data.sources) {
    const name = publishers.get(publisherId) ?? publisher;
    publishers.set(publisherId, name);
    if (name !== publisher)
      report(
        `sources/${id}.json`,
        'publisher',
        `"${publisherId}" is "${name}" in another source, not "${publisher}"`,
      );
  }
}

function checkStates({ states, boundary, boundaries }: Parsed, report: Report) {
  const codes = new Set<string>();
  for (const { id, code } of states) {
    if (codes.has(code)) report('states.json', id, `the code ${code} is used twice`);
    codes.add(code);
  }
  if (!boundary || !boundaries) return;
  const areas = boundaries.features.map((feature) => feature.properties.name);
  const file = `geo/${boundary.localFile}`;
  if (areas.length !== boundary.unitCount)
    report(
      'geo/boundary.json',
      'unitCount',
      `is ${boundary.unitCount}, but ${file} has ${areas.length} areas`,
    );
  for (const { id, boundaryName } of states)
    if (!areas.includes(boundaryName))
      report('states.json', id, `${file} has no area named "${boundaryName}"`);
  areas.forEach((area, index) => {
    if (!states.some((state) => state.boundaryName === area))
      report(file, `features[${index}]`, `no state has the boundaryName "${area}"`);
    if (areas.indexOf(area) !== index)
      report(file, `features[${index}]`, `the area "${area}" appears twice`);
  });
}

/** A layer must be recognisable by its colour alone and by its shape alone. */
function checkLayers({ layers }: Parsed, report: Report) {
  for (const field of ['colour', 'shape'] as const)
    layers.forEach((layer, index) => {
      const first = layers.find((other) => other[field] === layer[field]);
      if (first && first !== layer)
        report('layers.json', `[${index}].${field}`, `is the same as for ${first.id}`);
    });
}

function checkAssets({ assets, states, boundaries }: Parsed, report: Report) {
  for (const asset of assets) {
    const file = fileOf('assets', asset);
    const checkBox = (point: Asset['point'], field: string) => {
      if (!isInNigeriaBox(point))
        report(
          file,
          field,
          `[${point.join(', ')}] is outside Nigeria (longitude ${nigeria.west} to ${nigeria.east}, latitude ${nigeria.south} to ${nigeria.north})`,
        );
    };
    checkBox(asset.point, 'point');
    asset.route?.forEach((point, index) => checkBox(point, `route[${index}]`));
    checkPlace(asset);

    if ((asset.status === 'not-stated') !== (asset.statusAsOf === undefined))
      report(
        file,
        'statusAsOf',
        asset.statusAsOf ? 'has no status to date' : `the status "${asset.status}" needs a date`,
      );
    if (asset.reviewBy <= asset.lastVerified) report(file, 'reviewBy', 'is not after lastVerified');
  }

  function checkPlace({ id, states: ids, offshore, precision, point }: Asset) {
    const file = fileOf('assets', { id });
    if (offshore) return;
    if (!ids.length) report(file, 'states', 'an onshore record needs a state');
    if (precision !== 'site' && precision !== 'locality') return;
    const names = states.filter((state) => ids.includes(state.id)).map((item) => item.boundaryName);
    const distances = (boundaries?.features ?? [])
      .filter((feature) => names.includes(feature.properties.name))
      .map((feature) => distanceTo(feature.geometry, point));
    const nearest = Math.min(...distances);
    if (distances.length && nearest > borderTolerance)
      report(
        file,
        'point',
        `[${point.join(', ')}] is ${nearest.toFixed(2)} degrees outside ${names.join(', ')}`,
      );
  }
}

/** The page of a business route has a place for each of these. Other steps are allowed. */
const neededSteps = [
  'customers',
  'validation',
  'launch',
  'first-customer',
  'equipment',
  'permits',
  'safety',
  'intelligence',
];

function checkRoute(route: Route, report: Report) {
  const file = fileOf('routes', route);
  for (const end of ['low', 'high'] as const) {
    const sum = route.costs.reduce((total, cost) => total + cost[end], 0);
    if (sum !== route.startup[end])
      report(
        file,
        `startup.${end}`,
        `is ${formatNumber(route.startup[end], 0)}, but the costs add up to ${formatNumber(sum, 0)}`,
      );
  }
  route.costs.forEach(({ basis, source }, index) => {
    if (basis !== 'assumption' && !source)
      report(file, `costs[${index}].source`, `the basis "${basis}" needs a source`);
  });
  for (const id of neededSteps)
    if (!route.steps.some((step) => step.id === id))
      report(file, 'steps', `the route page needs a step with the id "${id}"`);
  for (const field of ['costs', 'steps', 'permits'] as const) {
    const ids = route[field].map((item) => item.id);
    ids.forEach((id, index) => {
      if (ids.indexOf(id) !== index) report(file, `${field}[${index}].id`, `"${id}" is used twice`);
    });
  }
}

/** The dashboard and the first assistant name these series in their code. */
const neededSeries = ['combined', 'crude', 'gas', 'domestic'];

function checkSeries({ series: all, site, releases }: Parsed, ids: Ids, report: Report) {
  for (const series of all) {
    checkMonths(series);
    checkPart(series);
  }
  for (const id of neededSeries)
    if (!ids.series.has(id)) report(`series/${id}.json`, '', 'the dashboard needs this series');

  function checkMonths(series: Series) {
    const file = fileOf('series', series);
    const usesReleases = series.observations.some((row) => row.release !== undefined);
    const seen = new Set<string>();
    let previous = '';
    let published: number | undefined;
    for (const { period, value, note, release: id } of series.observations) {
      if (seen.has(period)) report(file, period, 'the month appears twice');
      else if (period < previous) report(file, period, 'the months are not in order');
      seen.add(period);
      previous = period;
      if (value === null) continue;

      if (site && period > site.checkedOn.slice(0, 7))
        report(file, period, `has a figure, but the data was checked on ${site.checkedOn}`);
      if (usesReleases && id === undefined) report(file, period, 'the figure names no release');
      const release = releases.find((item) => item.id === id);
      if (release && (period < release.covers.from || period > release.covers.to))
        report(file, period, `the release "${id}" does not cover this month`);
      const jump = published === undefined ? 0 : Math.abs(value - published) / published;
      if (jump > largestJump && !note)
        report(
          file,
          period,
          `${value} differs by more than ${largestJump * 100}% from the figure before it (${published}); correct it or add a note`,
        );
      published = value;
    }
  }

  function checkPart(part: Series) {
    if (part.partOf === undefined) return;
    const file = fileOf('series', part);
    if (part.partOf === part.id) report(file, 'partOf', 'a series cannot be part of itself');
    const whole = all.find((series) => series.id === part.partOf);
    if (!whole) return;
    if (whole.unit !== part.unit)
      report(file, 'partOf', `${whole.id} is in ${whole.unit}, not ${part.unit}`);
    for (const { period, value } of part.observations) {
      const total = whole.observations.find((row) => row.period === period)?.value;
      if (value !== null && total != null && value > total)
        report(file, period, `${value} is larger than ${whole.id} (${total}), which includes it`);
    }
  }
}
