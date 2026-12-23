// Expected page content, worked out from the files in data/. This is the only test file that knows
// where the facts are stored, so a data refresh or a new file layout never touches the specs.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { publicScope } from '../fixtures/public-scope.ts';

interface Observation {
  period: string;
  value: number | null;
  status: string;
}
interface Published extends Observation {
  value: number;
}
interface Metric {
  id: string;
  name: string;
  unit: string;
  source: string;
  display: { order: number };
  observations: (Observation & { release?: string })[];
}
interface Source {
  id: string;
  title: string;
  url: string;
}
interface Asset {
  id: string;
  name: string;
  layer: string;
  geography: string;
  description: string;
  evidence: [{ source: string }];
  route?: [number, number][];
}
interface Route {
  id: string;
  name: string;
  promise: string;
  atlasTarget: string;
  startup?: { low: number; high: number };
}

const folder = new URL('../../data/', import.meta.url);
const read = <T>(file: string): T => JSON.parse(readFileSync(new URL(file, folder), 'utf8')) as T;
/** A folder without records does not exist yet. */
const readAll = <T>(name: string): T[] =>
  existsSync(new URL(name, folder))
    ? readdirSync(new URL(name, folder)).map((file) => read<T>(`${name}/${file}`))
    : [];

const defined = <T>(value: T | undefined, label: string): T => {
  if (value === undefined) throw new Error(`The data files hold no ${label}`);
  return value;
};

/** The records that the pages show, out of everything in data/. */
const shown = <T extends { id: string }>(name: 'series' | 'assets' | 'routes' | 'glossary') =>
  readAll<T>(name).filter(({ id }) => publicScope[name].includes(id));

const releases = readAll<{ id: string; source: string }>('releases');

export const metrics = Object.fromEntries(
  shown<Metric>('series').map((series) => {
    const observations = series.observations
      .filter(({ period }) => period >= publicScope.month)
      // The public dataset is older than the status for a month that is still to come.
      .map((row) => (row.status === 'not_yet_published' ? { ...row, status: 'missing' } : row));
    // A series can name a source for all its years, and the months shown can have their own.
    const own = releases.filter(({ id }) => observations.some(({ release }) => release === id));
    const [source = series.source, ...others] = new Set(own.map((release) => release.source));
    return [series.id, { ...series, source: others.length ? series.source : source, observations }];
  }),
);
const usedReleases = new Set(
  Object.values(metrics).flatMap(({ observations }) => observations.map(({ release }) => release)),
);
const allSources = readAll<Source>('sources');
const urlOf = (id: string): string =>
  defined(
    allSources.find((source) => source.id === id),
    `source ${id}`,
  ).url;
const boundary = read<{ localFile: string; source: string }>('geo/boundary.json');
const listed = new Set([
  boundary.source,
  ...Object.values(metrics).map((series) => series.source),
  ...releases.filter(({ id }) => usedReleases.has(id)).map((release) => release.source),
  ...shown<{ id: string; cites: { source: string }[] }>('glossary').flatMap((term) =>
    term.cites.map((cite) => cite.source),
  ),
  ...read<{ listedSources: string[] }>('site.json').listedSources.filter((id) =>
    publicScope.listedSources.includes(id),
  ),
]);
/** What the Sources page lists. Guidance is listed with its route, and evidence with its asset. */
export const sources = allSources.filter(({ id }) => listed.has(id));
export const assets = shown<Asset>('assets').map((asset) => ({
  ...asset,
  url: urlOf(asset.evidence[0].source),
}));
/** The layers that hold an asset. This map tells them apart by colour, not by group and shape. */
export const layers = read<{ id: string; label: string; colour: string }[]>('layers.json')
  .filter((layer) => assets.some((asset) => asset.layer === layer.id))
  .map((layer) => (layer.id === 'terminal' ? { ...layer, colour: '#a16a28' } : layer));
/** The routes with a total, which are the ones that the pages show. */
export const routes = shown<Route>('routes').flatMap(({ startup, ...route }) =>
  startup ? { ...route, startup_ngn: [startup.low, startup.high] as [number, number] } : [],
);
export const stateNames = read<{ features: { properties: { name: string } }[] }>(
  `geo/${boundary.localFile}`,
).features.map((feature) => feature.properties.name);

export const metric = (id: string): Metric => defined(metrics[id], `series ${id}`);

export function latest(id: string): Published {
  const published = metric(id).observations.filter((row): row is Published => row.value !== null);
  return defined(published.at(-1), `published values for ${id}`);
}

export const sourceUrl = (id: string): string => urlOf(metric(id).source);

const format = (value: number, digits: number) =>
  value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const twoDecimals = (value: number) => format(value, 2);

/** The headline figure: millions of barrels a day, or billions of cubic feet a day. */
export function headline(id: string): string {
  const { period, value } = latest(id);
  if (metric(id).unit === 'kb/d') return `${format(value / 1000, 3)} m b/d`;
  const [year, month] = period.split('-').map(Number) as [number, number];
  return `${format(value / 1000 / new Date(Date.UTC(year, month, 0)).getUTCDate(), 3)} Bscf/d`;
}

export function monthName(period: string, month: 'short' | 'long'): string {
  const date = new Date(`${period}-01T00:00:00Z`);
  return new Intl.DateTimeFormat('en-US', { month, year: 'numeric', timeZone: 'UTC' }).format(date);
}

export function costRange([low, high]: [number, number]): string {
  const short = (value: number) => (value >= 1e6 ? `₦${value / 1e6}m` : `₦${value / 1e3}k`);
  return `${short(low)}–${short(high)}`;
}
