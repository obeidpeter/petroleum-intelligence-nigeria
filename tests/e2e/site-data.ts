// Expected page content, worked out from the files in data/. This is the only test file that knows
// where the facts are stored, so a data refresh or a new file layout never touches the specs.
import { readFileSync } from 'node:fs';

interface Observation {
  period: string;
  value: number | null;
  status: string;
  source?: string;
}
interface Published extends Observation {
  value: number;
}
interface Metric {
  name: string;
  unit: string;
  source: string;
  rows: Observation[];
}
interface Source {
  title: string;
  url: string;
}
interface Asset {
  id: string;
  name: string;
  geography: string;
  description: string;
  url: string;
  route?: [number, number][];
}
interface Route {
  id: string;
  name: string;
  promise: string;
  startup_ngn: [number, number];
}

const read = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8')) as T;

export const metrics = read<{ metrics: Record<string, Metric> }>('series.json').metrics;
const sourcesById = read<Record<string, Source>>('sources.json');
export const sources = Object.values(sourcesById);
export const assets = read<{ assets: Asset[] }>('gis.json').assets;
export const routes = read<{ routes: Route[] }>('founders.json').routes;
export const stateNames = read<{ features: { properties: { name: string } }[] }>(
  'nga-adm1-pilot.geojson',
).features.map((feature) => feature.properties.name);

const defined = <T>(value: T | undefined, label: string): T => {
  if (value === undefined) throw new Error(`The data files hold no ${label}`);
  return value;
};

export const metric = (id: string): Metric => defined(metrics[id], `series ${id}`);

export function latest(id: string): Published {
  const published = metric(id).rows.filter((row): row is Published => row.value !== null);
  return defined(published.at(-1), `published values for ${id}`);
}

export function sourceUrl(id: string): string {
  const key = latest(id).source ?? metric(id).source;
  return defined(sourcesById[key], `source ${key}`).url;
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
