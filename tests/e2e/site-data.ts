// Expected page content, worked out from the files in data/. This is the only test file that knows
// where the facts are stored, so a data refresh or a new file layout never touches the specs.
import { readdirSync, readFileSync } from 'node:fs';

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
  evidence: [{ url: string }];
  route?: [number, number][];
}
interface Route {
  id: string;
  name: string;
  promise: string;
  atlasTarget: string;
  startup: { low: number; high: number };
}

const folder = new URL('../../data/', import.meta.url);
const read = <T>(file: string): T => JSON.parse(readFileSync(new URL(file, folder), 'utf8')) as T;
const readAll = <T>(name: string): T[] =>
  readdirSync(new URL(name, folder)).map((file) => read<T>(`${name}/${file}`));

export const metrics = Object.fromEntries(
  readAll<Metric>('series').map((series) => [series.id, series]),
);
const allSources = readAll<Source>('sources');
const boundary = read<{ localFile: string; source: string }>('geo/boundary.json');
const guidance = new Set(readAll<{ sources: string[] }>('routes').flatMap((item) => item.sources));
const cited = new Set([
  boundary.source,
  ...Object.values(metrics).map((series) => series.source),
  ...readAll<{ sources: string[] }>('glossary').flatMap((item) => item.sources),
]);
/** What the Sources page lists: everything except guidance that only a business route uses. */
export const sources = allSources.filter(({ id }) => !guidance.has(id) || cited.has(id));
export const assets = readAll<Asset>('assets').map((asset) => ({
  ...asset,
  url: asset.evidence[0].url,
}));
export const layers =
  read<{ id: string; label: string; colour: string; order: number }[]>('layers.json');
export const routes = readAll<Route>('routes').map((route) => ({
  ...route,
  startup_ngn: [route.startup.low, route.startup.high] as [number, number],
}));
export const stateNames = read<{ features: { properties: { name: string } }[] }>(
  `geo/${boundary.localFile}`,
).features.map((feature) => feature.properties.name);

const defined = <T>(value: T | undefined, label: string): T => {
  if (value === undefined) throw new Error(`The data files hold no ${label}`);
  return value;
};

export const metric = (id: string): Metric => defined(metrics[id], `series ${id}`);

export function latest(id: string): Published {
  const published = metric(id).observations.filter((row): row is Published => row.value !== null);
  return defined(published.at(-1), `published values for ${id}`);
}

export function sourceUrl(id: string): string {
  const key = metric(id).source;
  return defined(
    allSources.find((source) => source.id === key),
    `source ${key}`,
  ).url;
}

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
