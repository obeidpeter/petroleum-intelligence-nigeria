// Made-up site data of the size that the real data is expected to reach: as many records and as many
// names of each kind, names like the real ones, and figures from a fixed sequence. It shows whether
// the assistant copes with many similar names, and how long it takes. The aliases of the main
// series are those of data/, because words such as "excluding" in an alias are easy to get wrong.
import { readFileSync } from 'node:fs';
import { siteData } from '../../src/data/dataset.ts';
import { validate, type DataFiles } from '../../src/data/validate.ts';
import { addMonths } from '../../src/shared/periods.ts';
import type { Entity, SiteData } from '../../src/shared/types.ts';
import { addReleases, makeFiles } from './data.ts';

type Series = Entity.Series;

const latest = '2026-10';
const sourceCount = 185;
const example = 'https://publisher.example';
/** Sources that a page names itself, because what it says from them is in no record. */
const namedInPages = ['usgs-energy-abbreviations', 'pia-2021', 'jodi-oil-manual'];

/** The same numbers on every run, from 0 up to 1. */
function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

interface Row {
  id: string;
  name: string;
  aliases?: string[];
  unit: string;
  quantity: Series['quantity'];
  months: number;
  level: number;
  partOf?: string;
  secondary?: true;
  kpi?: true;
  display?: Partial<Series['display']>;
}

const oil = { unit: 'kb/d', quantity: 'rate', months: 34 } as const;
const gas = { unit: 'MMSCF', quantity: 'volume', months: 70 } as const;
const rigs = { unit: 'rigs', quantity: 'count', months: 24 } as const;
const daily = { unit: 'million litres a day', quantity: 'rate', months: 24 } as const;
const stock = { unit: 'days', quantity: 'days', months: 20 } as const;

const named: Row[] = [
  {
    ...oil,
    id: 'combined',
    name: 'Oil and condensate',
    aliases: [
      'oil production',
      'oil output',
      'crude oil and condensate',
      'crude and condensate',
      'crude oil plus condensate',
      'crude plus condensate',
      'liquids',
    ],
    level: 1700,
    kpi: true,
    display: { unit: 'm b/d', divisor: 1000, digits: 3 },
  },
  {
    ...oil,
    id: 'crude',
    name: 'Crude oil only',
    aliases: [
      'crude oil',
      'crude',
      'crude only',
      'crude oil excluding condensate',
      'crude oil production',
    ],
    level: 1500,
    partOf: 'combined',
    kpi: true,
  },
  {
    ...oil,
    id: 'crude-cbn',
    name: 'Crude oil, Central Bank figures',
    aliases: ['crude oil production, Central Bank'],
    unit: 'mb/d',
    months: 70,
    level: 1.5,
    secondary: true,
  },
  {
    ...gas,
    id: 'gas',
    name: 'Gross gas production',
    aliases: ['gas production', 'gas output', 'gross gas', 'gross production of gas'],
    level: 240000,
    display: { unit: 'Bscf/d', divisor: 1000, digits: 3, perDay: true },
  },
  { ...gas, id: 'gas-associated', name: 'Associated gas', level: 150000, partOf: 'gas' },
  { ...gas, id: 'gas-nonassociated', name: 'Non-associated gas', level: 90000, partOf: 'gas' },
  {
    ...gas,
    id: 'gas-field-use',
    name: 'Gas used in the fields',
    aliases: ['field use'],
    level: 20000,
    partOf: 'gas',
  },
  {
    ...gas,
    id: 'domestic',
    name: 'Domestic gas sales',
    aliases: ['domestic sales', 'domestic gas supply', 'gas sold locally'],
    level: 65000,
    partOf: 'gas',
    kpi: true,
  },
  { ...gas, id: 'gas-exports', name: 'Gas exports', level: 90000, partOf: 'gas' },
  { ...gas, id: 'gas-utilised', name: 'Gas utilised', level: 215000, partOf: 'gas' },
  {
    ...gas,
    id: 'gas-flared',
    name: 'Gas flared',
    aliases: ['gas flaring', 'flared gas'],
    level: 17000,
    partOf: 'gas',
  },
  { ...gas, id: 'gas-shrinkage', name: 'Gas shrinkage', level: 4000, partOf: 'gas' },
  { ...rigs, id: 'rigs-active', name: 'Active rigs', level: 35, partOf: 'rigs-total' },
  { ...rigs, id: 'rigs-standby', name: 'Rigs on standby', level: 8, partOf: 'rigs-total' },
  { ...rigs, id: 'rigs-stacked', name: 'Stacked rigs', level: 5, partOf: 'rigs-total' },
  { ...rigs, id: 'rigs-moving', name: 'Rigs on the move', level: 3, partOf: 'rigs-total' },
  { ...rigs, id: 'rigs-total', name: 'All rigs', aliases: ['rig count'], level: 51 },
  {
    ...oil,
    id: 'crude-to-refineries',
    name: 'Crude received by refineries',
    level: 480,
    months: 8,
  },
  {
    id: 'price-crude',
    name: 'Bonny Light price',
    aliases: ['crude oil price', 'oil price', 'price of crude oil'],
    unit: 'US$/barrel',
    quantity: 'price',
    months: 250,
    level: 75,
  },
];

const fuels = [
  ['petrol', 'Petrol', ['pms']],
  ['diesel', 'Diesel', ['ago']],
  ['aviation-fuel', 'Aviation fuel', ['jet fuel']],
  ['lpg', 'Cooking gas', ['lpg']],
  ['kerosene', 'Kerosene', ['dpk']],
] as const;

const activities = [
  ['supply', 'supply', daily],
  ['supply-domestic', 'supply from refineries in Nigeria', daily],
  ['imports', 'imports', daily],
  ['consumption', 'consumption', daily],
  ['stock-days', 'days of stock', stock],
] as const;

const rows: Row[] = [
  ...named,
  ...fuels.flatMap(([fuel, name, short], fuelIndex) =>
    activities.map(([id, words, kind], index): Row => ({
      ...kind,
      id: `${fuel}-${id}`,
      name: `${name} ${words}`,
      aliases: short.map((alias) => `${alias} ${words}`),
      level: 10 + fuelIndex * 7 + index * 3,
    })),
  ),
  // Until there are 45 of them.
  { ...gas, id: 'gas-to-power', name: 'Gas delivered to power plants', level: 25000, months: 12 },
];

function makeSeries(row: Row, order: number): Series {
  const next = sequence(order + 1);
  const { id, name, aliases = [], unit, quantity, months, level, display } = row;
  const digits = quantity === 'count' ? 0 : 2;
  return {
    id,
    name,
    shortName: name,
    group: quantity === 'price' ? 'Prices' : 'Test group',
    aliases,
    unit,
    quantity,
    frequency: 'monthly',
    geography: 'NG',
    grain: 'national',
    source: `statistics-${String((order % 9) + 1).padStart(3, '0')}`,
    description: `${name}, made up for tests.`,
    ...(row.partOf ? { partOf: row.partOf } : {}),
    ...(row.secondary ? { secondary: true } : {}),
    display: { unit, divisor: 1, digits, order, ...(row.kpi ? { kpi: true } : {}), ...display },
    cadence: { lagDays: 30 },
    observations: Array.from({ length: months }, (_, index) => ({
      period: addMonths(latest, index - months + 1),
      value: Number((level * (0.96 + next() * 0.08)).toFixed(digits)),
      status: index > months - 4 ? 'provisional' : 'reported',
    })),
  };
}

const starts = 'Aba Eko Iju Oba Uma Ere Ogu Ika Ado Emu Ubi Ala Osi Ewe Ibe Aku'.split(' ');
const ends = 'dara kiri mongo ribe tolu wari nassa bele gono sheka lumo pari'.split(' ');

/** Made-up place names: 192 of them. */
const placeNames = starts.flatMap((first) => ends.map((last) => first + last));

const numbered = <Item>(count: number, make: (index: number, number: string) => Item): Item[] =>
  Array.from({ length: count }, (_, index) => make(index, String(index + 1).padStart(3, '0')));

const pick = <Item>(items: readonly Item[], index: number): Item =>
  items[index % items.length] as Item;

/** Every state, as in data/. Rivers keeps the outline of the small made-up data. */
const states = JSON.parse(
  readFileSync(new URL('../../data/states.json', import.meta.url), 'utf8'),
) as Entity.State[];

const ground = JSON.parse(
  readFileSync(new URL('../../data/geo/ground.json', import.meta.url), 'utf8'),
) as Entity.Ground;

const outlines: Entity.Boundaries['features'] = states
  .filter(({ id }) => id !== 'rivers')
  .map(({ boundaryName }, index) => {
    const [west, south] = [3 + (index % 9), 7 + Math.floor(index / 9)];
    const corners: [number, number][] = [
      [west, south],
      [west + 0.5, south],
      [west + 0.5, south + 0.5],
      [west, south],
    ];
    return {
      type: 'Feature',
      properties: { name: boundaryName },
      geometry: { type: 'Polygon', coordinates: [corners] },
    };
  });

/** Words of the trade: 360 of them, such as "flowback" and "logside". */
const jargon = (
  'bar cap cast drift flow frac head kick line log mud pack pay pig plug pump rack seal sand side ' +
  'skid slug spud stem surge swab tank tie trip valve vent void wire yard roll grid'
)
  .split(' ')
  .flatMap((first) =>
    'back down hole off out over side string up way'.split(' ').map((last) => first + last),
  );

const subjects =
  'royalty decommissioning marginal frontier bidding relinquishment flowline separator ' +
  'manifold wellhead casing drilling seismic reservoir porosity viscosity gravity sulphur';
const kinds = 'plan fund rate licence notice test survey report account contract'.split(' ');

/** The files of a data folder of the expected size. */
export function makeLargeFiles(): DataFiles {
  const files = makeFiles();
  const [source, asset, route, term, topic] = [
    files['sources/oil.json'] as Entity.Source,
    files['assets/alpha.json'] as Entity.Asset,
    files['routes/shop.json'] as Entity.Route,
    files['glossary/mmscf.json'] as Entity.Term,
    files['topics/prices.json'] as Entity.Topic,
  ];
  for (const path of Object.keys(files))
    if (path.startsWith('series/') || path === 'sources/oil.json') delete files[path];
  const add = (folder: string, records: readonly { id: string }[]) => {
    for (const record of records) files[`${folder}/${record.id}.json`] = record;
  };
  (files['site.json'] as Entity.Site).checkedOn = '2026-12-02';
  files['states.json'] = states;
  (files['geo/boundary.json'] as Entity.Boundary).unitCount = states.length;
  (files['geo/states.geojson'] as Entity.Boundaries).features.push(...outlines);
  files['geo/ground.json'] = {
    ...ground,
    madeFrom: (files['geo/ground.json'] as Entity.Ground).madeFrom,
  } satisfies Entity.Ground;
  files['sources/round.json'] = {
    ...source,
    id: 'round',
    title: 'Licensing round',
    url: `${example}/round`,
    terms: { ...source.terms, policy: 'publish', status: 'stated' },
  } satisfies Entity.Source;

  add(
    'sources',
    numbered(sourceCount, (index, number): Entity.Source => ({
      ...source,
      id: `statistics-${number}`,
      title: `Statistics report ${number}`,
      publisher: `Agency ${pick(placeNames, index % 23)}`,
      publisherId: `agency-${(index % 23) + 1}`,
      url: `https://agency.example/${number}`,
    })),
  );
  add(
    'sources',
    namedInPages.map((id): Entity.Source => ({
      ...source,
      id,
      title: id,
      url: `${example}/${id}`,
    })),
  );
  add('series', rows.map(makeSeries));
  add(
    'assets',
    numbered(164, (index, number): Entity.Asset => {
      const place = pick(placeNames, index);
      const kind = pick(['field', 'terminal', 'pipeline', 'refinery'], index);
      return {
        ...asset,
        id: `asset-${number}`,
        name: `${place} ${kind}`,
        aliases: [
          place,
          `${place} ${pick(['marine', 'crude oil', 'gas', 'main'], index)} ${kind}`,
          `${place} ${pick(jargon, index * 7)}`,
          ...(index % 2 ? [`OML ${100 + index}`] : []),
        ],
      };
    }),
  );
  add(
    'routes',
    numbered(9, (index, number): Entity.Route => ({
      ...route,
      id: `route-${number}`,
      name: `${pick(['Fuel', 'Gas', 'Safety', 'Logistics', 'Training'], index)} business ${pick(placeNames, index + 50)}`,
      aliases: ['shop', 'firm', 'company', 'trade', 'licence', 'permit'].map(
        (word) => `${pick(jargon, index * 11)} ${word}`,
      ),
    })),
  );
  add(
    'glossary',
    numbered(160, (index, number): Entity.Term => ({
      ...term,
      id: `term-${number}`,
      term: `${pick(subjects.split(' '), index)} ${pick(kinds, Math.floor(index / 18))}`,
      aliases: [
        `T${number}`,
        pick(jargon, index),
        ...[1, 2, 3]
          .slice(index % 2)
          .map((step) => `${pick(jargon, index + step * 53)} ${pick(kinds, index + step)}`),
      ],
      category: index % 8 ? 'production' : 'institutions',
      // Every source has to be cited somewhere.
      cites: [
        ...[index, index + 160]
          .filter((at) => at < sourceCount)
          .map((at) => ({ source: `statistics-${String(at + 1).padStart(3, '0')}` })),
        ...(index ? [] : namedInPages.map((id) => ({ source: id }))),
      ],
    })),
  );
  add(
    'guide',
    numbered(45, (index, number): Entity.Guide => ({
      id: `section-${number}`,
      guide: 'petroleum-industry-act',
      order: index + 1,
      title: `What the Act says about ${pick(subjects.split(' '), index)} ${number}`,
      summary: 'A made-up summary.',
      paragraphs: [{ text: 'A made-up paragraph.', cites: [{ source: 'registry' }] }],
      reviewedOn: '2025-04-01',
    })),
  );
  add(
    'calendar',
    numbered(32, (index, number): Entity.Event => ({
      id: `event-${number}`,
      title: `Filing day ${pick(placeNames, index + 80)}`,
      kind: 'filing',
      yearly: `0${(index % 9) + 1}-15`,
      deadline: 'by',
      certainty: 'expected',
      text: 'A made-up event.',
      cites: [{ source: 'registry' }],
      reviewedOn: '2025-04-01',
    })),
  );
  add(
    'blocks',
    numbered(40, (index, number): Entity.Block => ({
      id: `ppl-${number}`,
      name: `PPL ${200 + index}`,
      round: '2025 round',
      terrain: 'Onshore',
      status: 'Offered',
      source: 'round',
    })),
  );
  add(
    'topics',
    numbered(38, (index, number): Entity.Topic => ({
      ...topic,
      id: `topic-${number}`,
      label: `${pick(['Tax', 'Wages', 'Theft', 'Weather'], index)} in ${pick(placeNames, index + 120)}`,
      aliases: [
        ...['oil production by', 'gas supply by', 'price of', 'number of'].map(
          (words) => `${words} ${pick(jargon, index * 3 + 200)}`,
        ),
        `${pick(jargon, index * 3 + 201)} cost`,
        ...(index % 3 ? [`${pick(jargon, index * 3 + 202)} jobs`] : []),
      ],
    })),
  );
  add(
    'tables',
    numbered(10, (index, number): Omit<Entity.Table, 'release'> => ({
      id: `table-${number}`,
      title: `Licences by ${pick(['terrain', 'contract', 'age', 'holder', 'size'], index)} ${number}`,
      shortTitle: `Licence table ${number}`,
      group: 'Licences',
      aliases: [],
      source: 'statistics-001',
      asOf: '2025-03-31',
      description: 'A made-up table.',
      notes: [],
      columns: [
        { id: 'kind', label: 'Kind', type: 'text' },
        { id: 'count', label: 'Licences', type: 'number' },
      ],
      rows: [
        ['One', 10],
        ['Two', 20],
      ],
      checkedOn: '2025-04-02',
    })),
  );
  return addReleases(files);
}

export const makeLargeSiteData = (): SiteData => siteData(validate(makeLargeFiles()));
