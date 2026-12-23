// Expected page content, worked out from the files in data/. This is the only test file that knows
// where the facts are stored, so a data refresh or a new file layout never touches the specs.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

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
  observations: Observation[];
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

export const metrics = Object.fromEntries(
  readAll<Metric>('series').map((series) => [series.id, series]),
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
  ...readAll<{ source: string }>('releases').map((release) => release.source),
  ...readAll<{ cites: { source: string }[] }>('glossary').flatMap((term) =>
    term.cites.map((cite) => cite.source),
  ),
  ...read<{ listedSources: string[] }>('site.json').listedSources,
]);
/** What the Sources page lists. Guidance is listed with its route, and evidence with its asset. */
export const sources = allSources.filter(({ id }) => listed.has(id));
export const assets = readAll<Asset>('assets').map((asset) => ({
  ...asset,
  url: urlOf(asset.evidence[0].source),
}));
/** The layers that hold an asset. This map tells them apart by colour, not by group and shape. */
export const layers = read<{ id: string; label: string; colour: string }[]>('layers.json')
  .filter((layer) => assets.some((asset) => asset.layer === layer.id))
  .map((layer) => (layer.id === 'terminal' ? { ...layer, colour: '#a16a28' } : layer));
/** The routes with a total, which are the ones that the pages show. */
export const routes = readAll<Route>('routes').flatMap(({ startup, ...route }) =>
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
