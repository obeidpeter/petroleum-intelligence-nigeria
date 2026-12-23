// A small made-up data folder. The figures are round so that expected results are easy to check.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { toPublicShape } from '../../src/data/dataset.ts';
import { validate, type DataFiles } from '../../src/data/validate.ts';
import type { Boundaries, Dataset, Entity } from '../../src/shared/types.ts';

const checkedOn = '2025-04-02';

const source = (
  id: string,
  title: string,
  policy: 'publish' | 'aggregates' | 'link',
): Entity.Source => ({
  id,
  title,
  shortLabel: title,
  publisher: 'Test publisher',
  publisherId: 'publisher',
  kind: 'statistics',
  url: `https://publisher.example/${id}`,
  published: '1 April 2025',
  period: 'January to March 2025',
  method: 'Test method.',
  gaps: 'Test gaps.',
  frequency: 'Monthly',
  checkedOn,
  terms: {
    policy,
    status: policy === 'publish' ? 'stated' : 'not-found',
    statement: policy === 'publish' ? 'Free for any use.' : 'No reuse terms found.',
    attribution: 'Test publisher',
    decidedOn: checkedOn,
  },
  link: { status: 'ok', checkedOn },
});

const operator: Entity.Source = {
  ...source('operator', 'Alpha terminal', 'link'),
  publisher: 'Operator',
  publisherId: 'operator',
  kind: 'news',
  url: 'https://operator.example/alpha',
  period: '2025',
};

/** One value per month from January 2025. Null means missing. */
const series = (
  id: string,
  name: string,
  order: number,
  values: (number | null)[],
  partOf?: string,
): Entity.Series => ({
  id,
  name,
  shortName: name,
  group: 'Test group',
  aliases: [],
  unit: order < 3 ? 'kb/d' : 'MMSCF',
  quantity: order < 3 ? 'rate' : 'volume',
  frequency: 'monthly',
  geography: 'NG',
  grain: 'national',
  source: order < 3 ? 'oil' : 'gas',
  description: `${name} for tests.`,
  ...(partOf ? { partOf } : {}),
  display:
    order < 3
      ? { unit: 'm b/d', divisor: 1000, digits: 3, order }
      : { unit: 'Bscf/d', divisor: 1000, perDay: true, digits: 3, order },
  cadence: { lagDays: 10 },
  observations: values.map((value, index) => ({
    period: `2025-${String(index + 1).padStart(2, '0')}`,
    value,
    status: value === null ? 'missing' : 'reported',
  })),
});

const step = (id: string) => ({ id, title: `Step ${id}`, text: `Test ${id}.` });

const site: Entity.Site = {
  checkedOn,
  notes: {
    reconciliation: 'The two reports agree.',
    mapCoverage: 'Test coverage.',
    routeEstimates: 'Test estimate.',
  },
  listedSources: [],
  awaitingRelease: ['combined', 'crude', 'domestic', 'gas'],
};

const states: Entity.State[] = [
  {
    id: 'rivers',
    code: 'NG-RI',
    name: 'Rivers',
    aliases: [],
    capital: 'Port Harcourt',
    zone: 'south-south',
    boundaryName: 'Rivers',
  },
];

const layers: Entity.Layer[] = [
  {
    id: 'terminal',
    label: 'Terminals',
    singular: 'Terminal',
    group: 'production',
    colour: '#336699',
    shape: 'circle',
    order: 1,
  },
];

const boundary: Entity.Boundary = {
  source: 'borders',
  name: 'Test boundaries',
  publisher: 'Test publisher',
  vintage: '2022',
  release: '2025-01-01',
  unitCount: 1,
  boundaryId: 'TEST',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  url: 'https://boundaries.example/',
  sourceDownload: 'https://boundaries.example/file',
  localFile: 'states.geojson',
  adaptations: 'None.',
  credit: 'Test credit.',
};

const boundaries: Entity.Boundaries = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Rivers' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [6, 4],
            [8, 4],
            [8, 6],
            [6, 4],
          ],
        ],
      },
    },
  ],
};

/** One state with straight borders: 6 to 8 degrees east and 4 to 6 degrees north. */
const ground: Entity.Ground = {
  credit: 'Test credit.',
  madeFrom: [
    { source: 'borders', file: 'test.geojson', sha256: '0'.repeat(64), use: 'The whole ground.' },
  ],
  parallel: 0,
  unitsPerDegree: 1000,
  states: [{ id: 'rivers', area: 2_000_000, at: [7300, -4700], border: [[0]] }],
  arcs: ['6000-4000 2000 0 0-2000-2000 2000'],
  beyond: ['2000-9000 10000 0 0 6000-2000 0 0-2000-8000 0'],
  borders: ['5000-9000 0 3000'],
  sea: [{ km: 100, outline: '1000-10000 12000 0 0 8000-12000 0' }],
  names: [{ name: 'Test sea', kind: 'water', at: [[4000, -2000]] }],
};

const alpha: Entity.Asset = {
  id: 'alpha',
  name: 'Alpha terminal',
  aliases: ['Alpha'],
  layer: 'terminal',
  sector: 'Downstream',
  geography: 'Rivers coast',
  states: ['rivers'],
  offshore: false,
  precision: 'locality',
  precisionNote: 'Test precision.',
  location: { method: 'sketch' },
  point: [7, 4.5],
  status: 'not-stated',
  description: 'A test terminal.',
  evidence: [
    { source: 'operator', supports: 'Existence' },
    { source: 'registry', supports: 'Ownership', date: '2024-02-01' },
  ],
  lastVerified: checkedOn,
  reviewBy: '2025-07-02',
};

const shop: Entity.Route = {
  id: 'shop',
  name: 'Test shop',
  aliases: [],
  tier: 'Lower capital',
  promise: 'Test promise.',
  sector: 'Downstream',
  atlasTarget: 'alpha',
  startup: { low: 1_000_000, high: 2_500_000 },
  workingCapital: { low: 500_000, high: 900_000 },
  costs: [
    { id: 'rent', label: 'Rent', low: 400_000, high: 1_000_000, basis: 'assumption' },
    { id: 'stock', label: 'Stock', low: 600_000, high: 1_500_000, basis: 'assumption' },
  ],
  workingCapitalBasis: 'Test basis.',
  costNote: 'Test note.',
  steps: [
    'customers',
    'validation',
    'launch',
    'first-customer',
    'equipment',
    'permits',
    'safety',
    'intelligence',
  ].map(step),
  permits: [
    {
      id: 'registration',
      title: 'Registration',
      authority: 'Registry',
      text: 'Register.',
      order: 1,
      main: true,
      cites: [{ source: 'registry' }],
    },
  ],
  sources: ['registry'],
  reviewedOn: '2025-04-01',
};

const mmscf: Entity.Term = {
  id: 'mmscf',
  term: 'MMSCF',
  aliases: ['mmscf'],
  category: 'units',
  definition: 'A gas volume.',
  related: [],
  cites: [{ source: 'gas' }],
};

const prices: Entity.Topic = {
  id: 'prices',
  label: 'Prices',
  aliases: ['price'],
  reason: 'The site holds no prices.',
  nearest: [{ label: 'Alpha terminal', to: 'map/alpha' }],
};

/** Valid data. Every call returns a new copy, so a test may change it. */
export const makeFiles = (): DataFiles =>
  structuredClone({
    'site.json': site,
    'states.json': states,
    'layers.json': layers,
    'geo/boundary.json': boundary,
    'geo/states.geojson': boundaries,
    'geo/ground.json': ground,
    'sources/oil.json': {
      ...source('oil', 'Oil report', 'aggregates'),
      catalogue: 'https://catalogue.example/reports',
    },
    'sources/gas.json': source('gas', 'Gas report', 'aggregates'),
    'sources/borders.json': source('borders', 'Borders', 'publish'),
    'sources/registry.json': source('registry', 'Registry', 'link'),
    'sources/operator.json': operator,
    'series/combined.json': series('combined', 'Oil and condensate', 1, [1000, 1100, null]),
    'series/crude.json': series('crude', 'Crude oil only', 2, [900, 950, null], 'combined'),
    'series/domestic.json': series('domestic', 'Domestic gas sales', 3, [50, 40, 50], 'gas'),
    'series/gas.json': series('gas', 'Gross gas production', 4, [200, 210, 220]),
    'assets/alpha.json': alpha,
    'routes/shop.json': shop,
    'glossary/mmscf.json': mmscf,
    'topics/prices.json': prices,
  });

/** The made-up data in the shape of /data/public.json. */
export const makeDataset = (): Dataset => toPublicShape(validate(makeFiles()));

/** The states of the made-up data, as the worker serves them. */
export const makeBoundaries = (): Boundaries => validate(makeFiles()).boundaries;

/** Changes one file in place. */
export function change<Content>(
  files: DataFiles,
  path: string,
  edit: (content: Content) => unknown,
): void {
  if (!Object.hasOwn(files, path)) throw new Error(`There is no ${path}`);
  edit(files[path] as Content);
}

/** Gives each series and table without a release one, as if it had been loaded from a file. */
export function addReleases(files: DataFiles): DataFiles {
  const { checkedOn: retrievedOn } = files['site.json'] as Entity.Site;
  const add = (id: string, source: string, covers: Entity.Release['covers']) => {
    const release: Entity.Release = {
      id: `test-${id}`,
      source,
      title: `Test file of ${id}`,
      fileUrl: `https://publisher.example/${id}.pdf`,
      sha256: createHash('sha256').update(id).digest('hex'),
      bytes: 1,
      mediaType: 'application/pdf',
      retrievedOn,
      covers,
      extractor: 'test',
    };
    files[`releases/${release.id}.json`] = release;
    return release.id;
  };
  for (const [path, content] of Object.entries(files)) {
    if (path.startsWith('series/')) {
      const { id, source: from, observations } = content as Entity.Series;
      const figures = observations.filter((row) => row.value !== null && !row.release);
      const [first, last] = [figures[0], figures.at(-1)];
      if (!first || !last) continue;
      const release = add(id, from, { from: first.period, to: last.period });
      for (const row of figures) row.release = release;
    }
    if (path.startsWith('tables/')) {
      const table = content as Entity.Table;
      const month = table.asOf?.slice(0, 7) ?? '';
      table.release ??= add(table.id, table.source, table.covers ?? { from: month, to: month });
    }
  }
  change<Entity.Site>(files, 'site.json', (item) => delete item.awaitingRelease);
  return files;
}

export async function writeDataFiles(folder: string, files: DataFiles): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    const file = join(folder, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(content, null, 2) + '\n');
  }
}
