import assert from 'node:assert/strict';
import test from 'node:test';
import { check, DataError, validate, type DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles } from '../../fixtures/data.ts';

type Fault = [name: string, edit: (files: DataFiles) => unknown, problem: RegExp];

const inFile =
  <Content>(path: string) =>
  (edit: (content: Content) => unknown) =>
  (files: DataFiles) =>
    change<Content>(files, path, edit);
const crude = inFile<Entity.Series>('series/crude.json');
const gas = inFile<Entity.Series>('series/gas.json');
const alpha = inFile<Entity.Asset>('assets/alpha.json');
const shop = inFile<Entity.Route>('routes/shop.json');
const oilReport = inFile<Entity.Source>('sources/oil.json');
const registry = inFile<Entity.Source>('sources/registry.json');
const mmscf = inFile<Entity.Term>('glossary/mmscf.json');
const prices = inFile<Entity.Topic>('topics/prices.json');
const rivers = inFile<[Entity.State]>('states.json');
const terminal = inFile<Entity.Layer[]>('layers.json');
const row = (series: Entity.Series, index = 0) => series.observations[index] as Entity.Observation;
const cost = (route: Entity.Route) => route.costs[0] as Entity.Route['costs'][number];

const release: Entity.Release = {
  id: 'oil-2025',
  source: 'oil',
  title: 'Oil report',
  fileUrl: 'https://publisher.example/oil.pdf',
  sha256: 'a'.repeat(64),
  bytes: 10,
  mediaType: 'application/pdf',
  retrievedOn: '2025-04-02',
  covers: { from: '2025-01', to: '2025-01' },
  extractor: 'publisher',
};
const march: Entity.Release = {
  ...release,
  ...{ id: 'oil-march', sha256: 'b'.repeat(64), covers: { from: '2025-03', to: '2025-03' } },
};
const withRelease = (edit: Partial<Entity.Release>) => (files: DataFiles) =>
  (files['releases/oil-2025.json'] = { ...release, ...edit });
/** The figure of a report for a whole year. */
const inReport = (
  year: number,
  value: number,
  edit: Partial<Entity.AnnualFigure> = {},
): Entity.AnnualFigure => ({ year, value, source: 'oil', locator: 'Table 1', ...edit });
const feeTable: Entity.FeeTable = {
  id: 'registry-fees',
  title: 'Fees',
  authority: 'Registry',
  source: 'registry',
  status: 'in-force',
  effectiveOn: '2025-01-01',
  retrievedOn: '2025-04-02',
  rows: [
    {
      id: 'basic',
      group: 'All',
      item: 'Registration',
      amount: 10_000,
      currency: 'NGN',
      printed: 'N10,000',
      locator: 'page 1',
    },
  ],
};
const block: Entity.Block = {
  id: 'block-1',
  name: 'Block 1',
  round: '2025',
  terrain: 'Onshore',
  status: 'Open',
  source: 'oil',
};
const event: Entity.Event = {
  id: 'annual-return',
  title: 'Annual return',
  kind: 'filing',
  yearly: '01-31',
  deadline: 'by',
  certainty: 'confirmed',
  text: 'File the return.',
  cites: [{ source: 'registry', locator: 'section 1' }],
  reviewedOn: '2025-04-02',
};
const section: Entity.Guide = {
  id: 'act-overview',
  guide: 'petroleum-industry-act',
  order: 1,
  title: 'The Act',
  summary: 'What the Act does.',
  paragraphs: [{ text: 'The Act sets up a regulator.', cites: [{ source: 'registry' }] }],
  related: ['glossary/mmscf', 'licensing'],
  reviewedOn: '2025-04-02',
};
const table: Entity.Table = {
  id: 'licences-by-type',
  title: 'Licences by type',
  shortTitle: 'Licences',
  group: 'Licences',
  aliases: [],
  source: 'oil',
  release: release.id,
  asOf: '2025-01-01',
  description: 'Test table.',
  notes: [],
  columns: [
    { id: 'type', label: 'Licence type', type: 'text' },
    { id: 'number', label: 'Number', type: 'number' },
    { id: 'share', label: 'Share', type: 'share', unit: '%' },
    { id: 'since', label: 'First year', type: 'year' },
  ],
  rows: [
    ['Leases', 30, 75, 2023],
    ['Prospecting licences', 10, 25, null],
  ],
  checkedOn: '2025-04-02',
};

/** Puts a copy of a record in its folder, with some fields changed. */
const withRecord =
  <Item extends { id: string }>(folder: string, record: Item) =>
  (edit: Partial<Item> | ((item: Item) => unknown) = {}) =>
  (files: DataFiles) => {
    const copy = structuredClone(record);
    if (typeof edit === 'function') edit(copy);
    else Object.assign(copy, edit);
    files[`${folder}/${record.id}.json`] = copy;
  };
const withBlock = withRecord('blocks', block);
const withEvent = withRecord('calendar', event);
const withSection = withRecord('guide', section);
/** The table, with the release it is from. */
const withTable =
  (edit: Partial<Entity.Table> | ((item: Entity.Table) => unknown) = {}) =>
  (files: DataFiles) => {
    files['releases/oil-2025.json'] ??= release;
    withRecord('tables', table)(edit)(files);
  };
/** The table with one column of numbers, the last of them marked. */
const withLastRow = (lastRow: NonNullable<Entity.Table['lastRow']>, counts: number[]) =>
  withTable({
    lastRow,
    columns: [table.columns[0]!, { id: 'count', label: 'Number', type: 'number' }],
    rows: counts.map((count, index) => [`Type ${index}`, count]),
  });
/** Gives a table with a file for each row a file for a column in its place. */
const withoutRowReleases = (files: Parameters<typeof change>[0]) =>
  change<Entity.Table>(files, `tables/${table.id}.json`, (item) => {
    delete item.rowReleases;
    item.covers = { from: '2025-01', to: '2025-01' };
    item.columns[1]!.releases = ['oil-2024'];
  });
/** Makes a table by month, with the figures of a series, from two releases. */
function byMonth(item: Entity.Table) {
  delete item.asOf;
  item.covers = { from: '2025-01', to: '2025-03' };
  item.rowReleases = [release.id, 'oil-march'];
  item.columns = [
    { id: 'month', label: 'Month', type: 'text' },
    { id: 'crude', label: 'Crude', type: 'number', series: 'crude' },
  ];
  item.rows = [
    ['2025-01', 1400],
    ['2025-03', 1420],
  ];
}
/** The table with a release for each row. The other release has the months before. */
const withRowReleases =
  (
    rowReleases: string[],
    edit: Partial<Entity.Release> = {},
    covers: Entity.Release['covers'] = { from: '2024-01', to: '2025-01' },
  ) =>
  (files: DataFiles) => {
    withTable((item) => {
      delete item.asOf;
      Object.assign(item, { covers, rowReleases });
    })(files);
    files['releases/oil-2024.json'] = {
      ...release,
      id: 'oil-2024',
      sha256: 'b'.repeat(64),
      covers: { from: '2024-01', to: '2024-12' },
      ...edit,
    };
  };
/** The fee table, with terms that allow it and a permit that refers to its row. */
const withFees =
  (edit: Partial<Entity.FeeTable> | ((item: Entity.FeeTable) => unknown) = {}) =>
  (files: DataFiles) => {
    withRecord('fees', feeTable)(edit)(files);
    registry((source) => (source.terms.policy = 'aggregates'))(files);
    shop((route) => {
      const fee = { table: 'registry-fees', row: 'basic' };
      route.permits[0]!.fee = fee;
      route.costs.push({ id: 'registration', label: 'Registration', basis: 'statutory', fee });
    })(files);
  };
const withStatutoryCost =
  (edit: (cost: Entity.Route['costs'][number]) => unknown = () => {}) =>
  (files: DataFiles) => {
    withFees()(files);
    shop((route) => edit(route.costs.at(-1)!))(files);
  };
const evidence = (asset: Entity.Asset) => asset.evidence[0]!;
const capacity = { value: 5, unit: 'kb/d', basis: 'Design', asOf: '2025-01-01', source: 'oil' };

const faults: Fault[] = [
  // Files
  ['an unknown file', (files) => (files['extra.json'] = {}), /^extra\.json: data\/ has no place/],
  ['an unknown folder', (files) => (files['wells/a.json'] = {}), /^wells\/a\.json: data\/ has no/],
  ['an absent file', (files) => delete files['layers.json'], /^layers\.json: the file is missing/],
  ['an absent map', (files) => delete files['geo/states.geojson'], /states\.geojson: the file is/],
  [
    'a list that is not one',
    (files) => (files['states.json'] = {}),
    /^states\.json: is not a list/,
  ],
  [
    'an id unlike the file name',
    alpha((asset) => (asset.id = 'beta')),
    /alpha\.json, id: is "beta"/,
  ],
  ['a field with a typo', alpha((asset) => Object.assign(asset, { nme: 1 })), /key: "nme"/],
  [
    'a fault in a list',
    terminal((layers) => (layers[0]!.label = '')),
    /^layers\.json, \[0\]\.label/,
  ],

  // Text, dates and ids
  ['an empty text', crude((series) => (series.unit = '')), /crude\.json, unit: is empty/],
  [
    'a stray space',
    crude((series) => (series.unit = ' kb/d')),
    /unit: starts or ends with a space/,
  ],
  [
    'two spaces in a row',
    mmscf((term) => term.aliases.push('gas  volume')),
    /mmscf\.json, aliases\[1\]: contains two spaces in a row/,
  ],
  ...['gas\u200bvolume', 'gas\u00advolume', '\ufeffgas', 'gas\u00a0volume'].map((alias): Fault => [
    `the characters ${JSON.stringify(alias)}`,
    mmscf((term) => term.aliases.push(alias)),
    /mmscf\.json, aliases\[1\]: contains an invisible character or an unusual space/,
  ]),
  ['a line break', crude((series) => (series.method = 'a\nb')), /method: contains a line break/],
  [
    'an unclosed tag',
    shop((route) => (route.promise = 'x <img src=x')),
    /promise: contains an HTML/,
  ],
  ['a closing tag', shop((route) => (route.promise = '</b>')), /promise: contains an HTML tag/],
  ['a tag in a link', oilReport((s) => (s.url = 'https://a.example/<b>')), /url: is not an https/],
  ...['https://a.example@b.example/', 'https://a:b@b.example', 'https:///a@b.example/'].map(
    (url): Fault => [
      `the user name in ${url}`,
      oilReport((source) => (source.url = url)),
      /oil\.json, url: has a user name before the host/,
    ],
  ),
  [
    'an impossible date',
    oilReport((s) => (s.checkedOn = '2025-02-30')),
    /checkedOn: is not a date/,
  ],
  [
    'a future check of a source',
    oilReport((s) => (s.checkedOn = '2999-01-01')),
    /oil\.json, checkedOn: 2999-01-01 is in the future/,
  ],
  [
    'a future decision about terms',
    oilReport((s) => (s.terms.decidedOn = '2999-01-01')),
    /oil\.json, terms\.decidedOn: 2999-01-01 is in the future/,
  ],
  [
    'a future check of an asset',
    alpha((asset) => Object.assign(asset, { lastVerified: '2999-01-01', reviewBy: '2999-02-01' })),
    /alpha\.json, lastVerified: 2999-01-01 is in the future/,
  ],
  [
    'evidence from the future',
    alpha((asset) => (evidence(asset).date = '2999-01-01')),
    /alpha\.json, evidence\[0\]\.date: 2999-01-01 is in the future/,
  ],
  [
    'a future review of a route',
    shop((route) => (route.reviewedOn = '2999-01-01')),
    /shop\.json, reviewedOn: 2999-01-01 is in the future/,
  ],
  ['an id with capitals', crude((series) => (series.source = 'Oil')), /source: is not an id/],

  // References
  ['the source of a series', crude((series) => (series.source = 'nope')), /unknown source "nope"/],
  ['a prototype name', crude((s) => (s.source = 'constructor')), /unknown source "constructor"/],
  [
    'the report behind the figure of a whole year',
    crude((series) => (series.annual = [inReport(2025, 1100, { source: 'nope' })])),
    /annual\[0\]\.source: unknown source "nope"/,
  ],
  ['the whole of a part', crude((series) => (series.partOf = 'nope')), /unknown series "nope"/],
  ['a release', crude((series) => (row(series).release = 'nope')), /2025-01, release: unknown rel/],
  ['a layer', alpha((asset) => (asset.layer = 'nope')), /layer: unknown layer "nope"/],
  ['the target on the map', shop((r) => (r.atlasTarget = 'nope')), /atlasTarget: "nope" is not an/],
  [
    'one of several targets on the map',
    shop((r) => (r.atlasTarget = ['alpha', 'nope'])),
    /atlasTarget\[1\]: "nope" is not an/,
  ],
  [
    'a target on the map that is named twice',
    shop((r) => (r.atlasTarget = ['alpha', 'alpha'])),
    /atlasTarget\[1\]: "alpha" is named twice/,
  ],
  [
    'a target on the map that stands in a layer of the list',
    shop((r) => (r.atlasTarget = ['alpha', 'terminal'])),
    /atlasTarget\[0\]: "alpha" is in the layer "terminal", which the list holds already/,
  ],
  [
    'the source of a permit',
    shop((r) => (r.permits[0]!.cites[0]!.source = 'nope')),
    /permits\[0\]\.cites\[0\]\.source: unknown source/,
  ],
  ['a date of a route', shop((r) => (r.dates = ['nope'])), /dates\[0\]: unknown event "nope"/],
  [
    'a date of a permit',
    shop((r) => (r.permits[0]!.dates = ['nope'])),
    /permits\[0\]\.dates\[0\]: unknown event "nope"/,
  ],
  [
    'a fee table',
    shop((route) => (route.permits[0]!.fee = { table: 'nope', row: 'basic' })),
    /permits\[0\]\.fee\.table: unknown fee table/,
  ],
  [
    'a related term',
    mmscf((term) => term.related.push('nope')),
    /related\[0\]: unknown glossary term/,
  ],
  [
    'the source of a definition',
    mmscf((term) => (term.cites[0]!.source = 'nope')),
    /cites\[0\]\.source: unknown source "nope"/,
  ],
  [
    'the evidence for an asset',
    alpha((asset) => (evidence(asset).source = 'nope')),
    /evidence\[0\]\.source: unknown source "nope"/,
  ],
  [
    'the source of a position',
    alpha((asset) => (asset.location.source = 'nope')),
    /location\.source: unknown source "nope"/,
  ],
  ['a related asset', alpha((asset) => (asset.related = ['nope'])), /related\[0\]: unknown asset/],
  [
    'a source to list',
    inFile<Entity.Site>('site.json')((site) => site.listedSources.push('nope')),
    /site\.json, listedSources\[0\]: unknown source "nope"/,
  ],
  [
    'one of several fees of a permit',
    (files) => {
      withFees()(files);
      shop(({ permits: [permit] }) => {
        delete permit!.fee;
        permit!.fees = ['basic', 'nope'].map((id) => ({ table: 'registry-fees', row: id }));
      })(files);
    },
    /permits\[0\]\.fees\[1\]\.row: registry-fees has no row "nope"/,
  ],
  ['the row of a fee', withFees((fees) => (fees.rows[0]!.id = 'other')), /has no row "basic"/],
  [
    'the fee of a guide section',
    withSection({ fees: [{ table: 'nope', row: 'basic' }] }),
    /act-overview\.json, fees\[0\]\.table: unknown fee table "nope"/,
  ],
  [
    'the fee of an event',
    withEvent({ fees: [{ table: 'nope', row: 'basic' }] }),
    /annual-return\.json, fees\[0\]\.table: unknown fee table "nope"/,
  ],
  [
    'a link to an asset',
    prices((topic) => (topic.nearest[0]!.to = 'map/x')),
    /nearest\[0\]\.to: "map\/x" leads nowhere: there is no asset or layer "x"/,
  ],
  [
    'a link of a guide section',
    withSection({ related: ['catalogue/x'] }),
    /related\[0\]: "catalogue\/x" leads nowhere: there is no series or table "x"/,
  ],
  [
    'a link in the old form',
    prices((topic) => (topic.nearest[0]!.to = '#atlas/alpha')),
    /nearest\[0\]\.to: is not a page of this site or an https address/,
  ],
  [
    'an id on a page that shows no records',
    withSection({ related: ['changes/alpha'] }),
    /related\[0\]: is not a page of this site/,
  ],

  // Use
  [
    'a source that nothing cites',
    alpha((asset) => (evidence(asset).source = 'oil')),
    /sources\/operator\.json: no record cites this source/,
  ],
  [
    'a fee row that nothing refers to',
    withFees((fees) => fees.rows.push({ ...fees.rows[0]!, id: 'spare' })),
    /registry-fees\.json, rows\[1\]: .* refers to "spare"/,
  ],

  // Names
  [
    'an alias listed twice',
    alpha((asset) => asset.aliases.push('ALPHA')),
    /"alpha" is listed twice/,
  ],
  ['a shared name', crude((s) => s.aliases.push('gross gas production')), /is also a name of/],
  [
    'an asset named like a layer',
    (files) => {
      files['assets/terminal.json'] = { ...(files['assets/alpha.json'] as object), id: 'terminal' };
    },
    /assets\/terminal\.json, id: "terminal" already names a layer/,
  ],
  [
    'a layer named like a view of the map',
    terminal((layers) => layers.push({ ...layers[0]!, id: 'gas', shape: 'star' })),
    /layers\.json, \[1\]\.id: "gas" already names a view of the map/,
  ],
  [
    'a table named like a series',
    (files) => (files['tables/crude.json'] = { ...table, id: 'crude' }),
    /tables\/crude\.json, id: "crude" already names a series/,
  ],
  [
    'two names for one publisher',
    oilReport((source) => (source.publisher = 'Another')),
    /sources\/oil\.json, publisher: "publisher" is "Test publisher" in another source/,
  ],
  [
    'one address under two ids',
    registry((source) => (source.url = 'https://www.publisher.example/oil/#page=2')),
    /sources\/registry\.json, url: is also the address of "oil"/,
  ],
  [
    'a source with two dates',
    registry((source) => (source.publishedOn = '2025-04-02')),
    /sources\/registry\.json, published: starts with another day than publishedOn, 2 April 2025/,
  ],
  [
    'a source with a day in words only',
    registry((source) => (source.published = '2 April 2025')),
    /sources\/registry\.json, published: is a day; add publishedOn/,
  ],

  // Terms
  [
    'figures from a link-only source',
    oilReport((source) => (source.terms.policy = 'link')),
    /series\/crude\.json, source: the terms policy of "oil" is "link"/,
  ],
  [
    'a fee table without permission',
    (files) => (files['fees/registry-fees.json'] = feeTable),
    /fees\/registry-fees\.json, source: .* "link", which does not allow figures/,
  ],
  [
    'single rows from an aggregates-only source',
    withBlock(),
    /blocks\/block-1\.json, source: .* "aggregates", which does not allow single rows/,
  ],
  [
    'rows to publish without permission',
    oilReport((source) => (source.terms.policy = 'publish')),
    /oil\.json, terms\.policy: "publish" needs an open licence/,
  ],
  [
    'figures from a restricted source',
    oilReport((source) => (source.terms.status = 'restricted')),
    /oil\.json, terms\.policy: the status "restricted" allows "link" only/,
  ],
  [
    'figures from a source without terms to apply',
    oilReport((source) => (source.terms.status = 'not-applicable')),
    /oil\.json, terms\.policy: the status "not-applicable" allows "link" only/,
  ],
  [
    'a list of pages in the words of the publisher',
    registry((source) =>
      Object.assign(source.terms, {
        status: 'stated',
        statement: 'Copying is allowed. Pages read: https://publisher.example/',
      }),
    ),
    /registry\.json, terms\.statement: readers see this text/,
  ],
  [
    'a table from a link-only source',
    withTable({ source: 'registry' }),
    /licences-by-type\.json, source: .* does not allow figures/,
  ],
  [
    'a table with one row for each company',
    withTable((item) => (item.columns[0]!.label = 'Company')),
    /columns\[0\]\.label: "Company" means one row for each/,
  ],
  [
    'a table with a row for a state',
    withTable((item) => (item.rows[1]![0] = 'Rivers')),
    /rows\[1\]\[0\]: "Rivers" names a single state/,
  ],
  [
    'a table with a row for a lease',
    withTable((item) => (item.rows[1]![0] = 'OML 118')),
    /rows\[1\]\[0\]: "OML 118" names a single/,
  ],
  [
    'a table with a column for an asset',
    withTable((item) => (item.columns[1]!.label = 'Alpha')),
    /columns\[1\]\.label: "Alpha" names a single/,
  ],
  [
    'a table with a row for a state under a longer name',
    withTable((item) => (item.rows[1]![0] = 'RIVERS STATE')),
    /rows\[1\]\[0\]: "RIVERS STATE" names a single .* \("Rivers"\), which the terms/,
  ],
  [
    'a table with a row for a company',
    withTable((item) => (item.rows[1]![0] = 'Delta Drilling Ltd')),
    /rows\[1\]\[0\]: "Delta Drilling Ltd" names a single state, asset, licence or company/,
  ],
  [
    'a table with a heading in the plural',
    withTable((item) => (item.columns[0]!.label = 'Terminals and streams')),
    /columns\[0\]\.label: "Terminals and streams" means one row for each/,
  ],
  [
    'a table with the operator in another column',
    withTable((item) => Object.assign(item.columns[3]!, { label: 'Main operator', type: 'text' })),
    /columns\[3\]\.label: "Main operator" means one row for each/,
  ],
  [
    'a table about one state',
    withTable({ title: 'Licences in Rivers' }),
    /licences-by-type\.json, title: "Licences in Rivers" names a single/,
  ],
  [
    'a series for one asset',
    gas((series) => (series.name = 'Petrol from the Alpha terminal')),
    /gas\.json, name: "Petrol from the Alpha terminal" names a single .* \("Alpha terminal"\)/,
  ],
  [
    'a series that is known by the name of an asset',
    gas((series) => series.aliases.push('alpha output')),
    /gas\.json, aliases\[0\]: "alpha output" names a single .* \("Alpha"\)/,
  ],
  [
    'a series for one state',
    gas((series) => (series.shortName = 'Rivers')),
    /gas\.json, shortName: "Rivers" names a single/,
  ],
  [
    'a series for one lease',
    (files) => {
      const own = { id: 'oml-118', name: 'A', shortName: 'B' };
      files['series/oml-118.json'] = { ...(files['series/gas.json'] as Entity.Series), ...own };
    },
    /oml-118\.json, id: "oml-118" names a single/,
  ],
  [
    'a series with figures from another source, for one asset',
    (files) => {
      files['sources/open.json'] = {
        ...(files['sources/gas.json'] as Entity.Source),
        id: 'open',
        url: 'https://publisher.example/open',
        terms: { ...(files['sources/gas.json'] as Entity.Source).terms, policy: 'publish' },
      };
      withRelease({ covers: { from: '2025-01', to: '2025-03' } })(files);
      gas((series) => {
        Object.assign(series, { source: 'open', name: 'Alpha' });
        for (const item of series.observations) item.release = release.id;
      })(files);
    },
    /gas\.json, name: "Alpha" names a single/,
  ],
  [
    'a capacity from a link-only source',
    alpha((asset) => (asset.capacity = { ...capacity, source: 'operator' })),
    /capacity\.source: .* does not allow figures/,
  ],
  [
    'a capacity from a table of statistics',
    alpha((asset) => (asset.capacity = capacity)),
    /capacity\.source: "oil" is a table of statistics/,
  ],
  [
    'a point from data without an open licence',
    alpha((asset) => (asset.location = { method: 'open-data-point', source: 'oil' })),
    /location\.source: .* does not allow single rows/,
  ],

  // States and layers
  ['a state without an area', rivers(([s]) => (s.boundaryName = 'River')), /no area named "River"/],
  [
    'an area without a state',
    rivers((states) => states.pop()),
    /no state has the boundaryName "Riv/,
  ],
  [
    'the number of areas',
    inFile<Entity.Boundary>('geo/boundary.json')((boundary) => (boundary.unitCount = 2)),
    /boundary\.json, unitCount: is 2, but geo\/states\.geojson has 1 areas/,
  ],
  [
    'two layers of one shape',
    terminal((layers) => layers.push({ ...layers[0]!, id: 'field' })),
    /layers\.json, \[1\]\.shape: is the same as for terminal/,
  ],
  [
    'two groups of one colour',
    terminal((layers) => layers.push({ ...layers[0]!, id: 'lng', shape: 'star', group: 'gas' })),
    /layers\.json, \[1\]\.colour: is the same as for terminal, which is in another group/,
  ],
  [
    'two colours in one group',
    terminal((layers) =>
      layers.push({ ...layers[0]!, id: 'field', shape: 'star', colour: '#000000' }),
    ),
    /layers\.json, \[1\]\.colour: differs from terminal, which is in its group/,
  ],

  // Assets
  [
    'a far-off point',
    alpha((asset) => (asset.point = [7, 9])),
    /point: \[7, 9\] is 3\.\d+ degrees out/,
  ],
  [
    'a corridor abroad',
    alpha(
      (a) =>
        (a.route = [
          [7, 5],
          [1, 5],
        ]),
    ),
    /route\[1\]: .* outside Nigeria/,
  ],
  [
    'an offshore point on land',
    alpha((asset) => Object.assign(asset, { offshore: true, states: [], point: [7.4, 4.8] })),
    /point: \[7\.4, 4\.8\] lies in Rivers, but the record is offshore/,
  ],
  ...(['region', 'corridor'] as const).map((precision): Fault => [
    `the mark of a ${precision} in another state`,
    alpha((asset) => Object.assign(asset, { precision, point: [7, 3.4] })),
    /point: \[7, 3\.4\] is 0\.60 degrees outside Rivers/,
  ]),
  ['an onshore asset without a state', alpha((asset) => (asset.states = [])), /needs a state/],
  [
    'an offshore asset with a state',
    alpha((asset) => (asset.offshore = true)),
    /states: an offshore record lies in no state/,
  ],
  [
    'a stated position without its source',
    alpha((asset) => (asset.location.method = 'stated')),
    /location\.source: the method "stated" needs a source/,
  ],
  [
    'a site drawn by hand',
    alpha((asset) => (asset.precision = 'site')),
    /precision: a position found by "sketch" is not a site/,
  ],
  [
    'an asset related to itself',
    alpha((asset) => (asset.related = ['alpha'])),
    /related\[0\]: a record cannot be related to itself/,
  ],
  [
    'an operating asset without a recent source',
    alpha((asset) => {
      Object.assign(asset, { status: 'operating', statusAsOf: '2025-01-31' });
      evidence(asset).date = '2024-12-31';
    }),
    /evidence: the status "operating" needs a source dated 2025 or later/,
  ],
  ['a status without a date', alpha((asset) => (asset.status = 'idle')), /"idle" needs a date/],
  ['a date without a status', alpha((a) => (a.statusAsOf = '2025-01-01')), /has no status to date/],
  [
    'a review in the past',
    alpha((asset) => (asset.reviewBy = '2025-01-01')),
    /reviewBy: is not after/,
  ],

  // Business routes
  [
    'a wrong total',
    shop((r) => (r.startup!.low = 1)),
    /startup\.low: is 1, but the costs add up to 1,0/,
  ],
  [
    'a reversed range',
    shop((r) => (r.workingCapital!.low = 1e9)),
    /workingCapital: the low amount is/,
  ],
  [
    'a reversed cost',
    shop((r) => (cost(r).low = 1e9)),
    /costs\[0\]: the low amount is above the high amount/,
  ],
  [
    'a statutory cost without a fee',
    shop((r) => (cost(r).basis = 'statutory')),
    /costs\[0\]\.fee: a statutory cost needs the row of a fee table/,
  ],
  [
    'a statutory cost with an amount of its own',
    withStatutoryCost((item) => Object.assign(item, { low: 1, high: 1 })),
    /costs\[2\]: a statutory cost takes its amount from the fee table/,
  ],
  [
    'a rate without a quantity',
    withFees((fees) => (fees.rows[0]!.per = 'year')),
    /costs\[2\]\.fee\.quantity: the fee is charged per year/,
  ],
  [
    'a fee beside an assumption',
    (files) => {
      withFees()(files);
      shop((r) => (cost(r).fee = { table: 'registry-fees', row: 'basic' }))(files);
    },
    /costs\[0\]\.fee: only a statutory cost has a fee/,
  ],
  [
    'an assumption without an amount',
    shop((r) => delete cost(r).high),
    /costs\[0\]: the basis "assumption" needs a low and a high amount/,
  ],
  [
    'a published price without a source',
    shop((r) => (cost(r).basis = 'published-price')),
    /costs\[0\]\.source: a published price needs a source/,
  ],
  [
    'a quote with an amount',
    shop((r) => (cost(r).basis = 'quote')),
    /costs\[0\]: the amount of a quote is not known/,
  ],
  [
    'a quote without a note',
    shop((r) => (r.costs[0] = { id: 'rent', label: 'Rent', basis: 'quote' })),
    /costs\[0\]\.note: a quote needs a note that says whom to ask/,
  ],
  [
    'a total with an unknown cost',
    shop((r) => (r.costs[0] = { id: 'rent', label: 'Rent', basis: 'quote', note: 'Ask owners.' })),
    /startup: "rent" has no amount, so the route can have no total/,
  ],
  [
    'working capital without a total',
    shop((r) => delete r.startup),
    /startup: a route has both startup and workingCapital, or neither/,
  ],
  [
    'a permit with one fee and with several',
    (files) => {
      withFees()(files);
      const fee = { table: 'registry-fees', row: 'basic' };
      shop((r) => (r.permits[0]!.fees = [fee, fee]))(files);
    },
    /permits\[0\]\.fees: takes the place of "fee"/,
  ],
  [
    'a step with a fee that is no cost',
    (files) => {
      withFees()(files);
      shop((r) => r.costs.pop())(files);
    },
    /permits\[0\]: no cost has the fee "basic" of "registration"/,
  ],
  [
    'a step that points nowhere',
    shop((r) => (r.permits[0]!.link = 'business/nope')),
    /permits\[0\]\.link: "business\/nope" leads nowhere/,
  ],
  [
    'a route without a main permit',
    shop((r) => delete r.permits[0]!.main),
    /permits: none is marked as "main"/,
  ],
  [
    'two permits in one place',
    shop((r) => r.permits.push({ ...r.permits[0]!, id: 'other' })),
    /permits\[1\]\.order: the place 1 is taken twice/,
  ],
  ['an absent step', shop((route) => route.steps.pop()), /needs a step with the id "intelligence"/],
  [
    'two costs with one id',
    shop((route) => (cost(route).id = 'stock')),
    /costs\[1\]\.id: "stock" is/,
  ],

  // Fee tables, tables, guides and events
  [
    'a schedule in force from an unknown day',
    withFees((fees) => delete fees.effectiveOn),
    /registry-fees\.json, effectiveOn: goes with the status "in-force"/,
  ],
  [
    'two fee rows with one id',
    withFees((fees) => fees.rows.push(fees.rows[0]!)),
    /registry-fees\.json, rows\[1\]\.id: "basic" is used twice/,
  ],
  [
    'an unknown fee for later years',
    withFees((fees) => (fees.rows[0]!.everyYear = { table: 'registry-fees', row: 'renewal' })),
    /rows\[0\]\.everyYear\.row: registry-fees has no row "renewal"/,
  ],
  [
    'a fee for later years that is not paid every year',
    withFees((fees) => {
      fees.rows[0]!.everyYear = { table: 'registry-fees', row: 'renewal' };
      fees.rows.push({ ...feeTable.rows[0]!, id: 'renewal' });
    }),
    /rows\[0\]\.everyYear: "renewal" does not say that it is paid every year itself/,
  ],
  [
    'a rate for later years after a fixed fee',
    withFees((fees) => {
      fees.rows[0]!.everyYear = { table: 'registry-fees', row: 'renewal' };
      fees.rows.push({ ...feeTable.rows[0]!, id: 'renewal', per: 'litre', everyYear: 'same-fee' });
    }),
    /rows\[0\]\.everyYear: "renewal" is charged per litre, and this row is not/,
  ],
  [
    'words on paying again beside a yearly fee',
    withFees((fees) =>
      Object.assign(fees.rows[0]!, { everyYear: 'same-fee', again: 'After a change.' }),
    ),
    /rows\[0\]\.again: is for a fee that is not paid every year/,
  ],
  [
    'a table without a day or months',
    withTable((item) => delete item.asOf),
    /asOf: needs either a day/,
  ],
  ['a short row', withTable((item) => item.rows[0]!.pop()), /rows\[0\]: has 3 cells for 4 columns/],
  [
    'a text in a column of numbers',
    withTable((item) => (item.rows[0]![1] = 'thirty')),
    /rows\[0\]\[1\]: "thirty" is not a number, as "number" asks/,
  ],
  [
    'a number in a column of text',
    withTable((item) => (item.rows[0]![0] = 7)),
    /rows\[0\]\[0\]: 7 is not a text, as "type" asks/,
  ],
  [
    'a share above the whole',
    withTable((item) => (item.rows[0]![2] = 101)),
    /rows\[0\]\[2\]: 101 is not a percentage/,
  ],
  [
    'a year that is not one',
    withTable((item) => (item.rows[0]![3] = 23)),
    /rows\[0\]\[3\]: 23 is not a year/,
  ],
  [
    'a row without a name',
    withTable((item) => (item.rows[0]![0] = null)),
    /rows\[0\]\[0\]: names no row/,
  ],
  [
    'two rows of one name',
    withTable((item) => (item.rows[1]![0] = 'Leases')),
    /rows\[1\]\[0\]: "Leases" already names a row/,
  ],
  [
    'the release of another source',
    (files) => {
      withRelease({ source: 'gas' })(files);
      withTable()(files);
    },
    /release: "oil-2025" is a file of "gas", not of "oil"/,
  ],
  [
    'a table without its release',
    withTable((item) => Reflect.deleteProperty(item, 'release')),
    /licences-by-type\.json, release: is missing/,
  ],
  [
    'a table of a day after its release',
    withTable({ asOf: '2025-02-01' }),
    /asOf: is outside the months that "oil-2025" covers \(2025-01 to 2025-01\)/,
  ],
  [
    'a table of months outside its release',
    withTable((item) => {
      delete item.asOf;
      item.covers = { from: '2024-12', to: '2025-01' };
    }),
    /covers: is outside the months that "oil-2025" covers/,
  ],
  [
    'a table with a month that none of its releases covers',
    (files) => {
      withRelease({})(files);
      files['releases/oil-march.json'] = march;
      withTable(byMonth)(files);
    },
    /covers: is outside the months that "oil-2025" covers \(2025-01 to 2025-01\) and "oil-march" covers/,
  ],
  [
    'fewer releases than rows',
    withRowReleases([release.id]),
    /rowReleases: names 1 releases for 2 rows/,
  ],
  [
    'rows that name another release than the table',
    withRowReleases(['oil-2024', 'oil-2024']),
    /rowReleases: does not name "oil-2025", the release of the table/,
  ],
  [
    'a row with an unknown release',
    withRowReleases(['nothing', release.id]),
    /rowReleases\[0\]: unknown release "nothing"/,
  ],
  [
    'a row with the release of another publisher',
    withRowReleases(['oil-2024', release.id], { source: 'operator' }),
    /rowReleases: "oil-2024" is a file of "operator", not of "oil"/,
  ],
  [
    'a row with the release of another month',
    (files) => {
      withRelease({ covers: { from: '2025-01', to: '2025-02' } })(files);
      files['releases/oil-march.json'] = march;
      withTable((item) => {
        byMonth(item);
        item.rowReleases = ['oil-march', release.id];
      })(files);
    },
    /rowReleases\[0\]: "oil-march" does not cover 2025-01/,
  ],
  [
    'a row with the release of another year',
    (files) => {
      withRowReleases([release.id, 'oil-2024'])(files);
      change<Entity.Table>(files, `tables/${table.id}.json`, (item) => {
        item.columns[0]!.type = 'year';
        item.rows.forEach((row, index) => (row[0] = 2024 + index));
      });
    },
    /rowReleases\[1\]: "oil-2024" does not cover 2025/,
  ],
  [
    'months before those of all its releases',
    withRowReleases(['oil-2024', release.id], {}, { from: '2023-12', to: '2025-01' }),
    /covers: is outside the months that "oil-2025" covers \(2025-01 to 2025-01\) and "oil-2024" covers \(2024-01 to 2024-12\)/,
  ],
  [
    'a column that repeats an unknown series',
    withTable((item) => (item.columns[1]!.series = 'nope')),
    /columns\[1\]\.series: unknown series "nope"/,
  ],
  [
    'a column that repeats a series in rows that are not months',
    withTable((item) => (item.columns[1]!.series = 'crude')),
    /columns\[1\]\.series: needs rows that are named by months/,
  ],
  [
    'a column from an unknown file',
    withTable((item) => (item.columns[1]!.releases = ['nothing'])),
    /columns\[1\]\.releases\[0\]: unknown release "nothing"/,
  ],
  [
    'a column from the file of the table',
    withTable((item) => (item.columns[1]!.releases = [release.id])),
    /columns\[1\]\.releases: names only the release of the table/,
  ],
  [
    'a file for the names of the rows',
    withTable((item) => (item.columns[0]!.releases = ['oil-2024', release.id])),
    /columns\[0\]\.releases: belongs to a column with figures/,
  ],
  [
    'a column with a file of other months',
    (files) => {
      withRowReleases(['oil-2024', release.id])(files);
      withoutRowReleases(files);
    },
    /columns\[1\]\.releases\[0\]: "oil-2024" covers 2024-01 to 2024-12 only/,
  ],
  [
    'a total that does not add up',
    withLastRow('total', [10, 20, 31]),
    /lastRow: the rows of "count" add up to 30, and the last one says 31/,
  ],
  [
    'a year that is above every month',
    withLastRow('year', [10, 20, 21]),
    /lastRow: the figure 21 of "count" for the year is not between the rows above it/,
  ],
  ['a total of one row', withLastRow('total', [10, 10]), /lastRow: needs two rows above the total/],

  // Releases
  [
    'a file downloaded before the months it covers',
    withRelease({ retrievedOn: '2024-12-31' }),
    /oil-2025\.json, retrievedOn: 2024-12-31 is before the last month the file covers \(2025-01\)/,
  ],
  [
    'a file downloaded after the last check',
    withRelease({ retrievedOn: '2025-04-03' }),
    /retrievedOn: 2025-04-03 is after the last check of the data \(2025-04-02\)/,
  ],
  [
    'a file downloaded before it was published',
    withRelease({ publisherDate: '2025-04-03' }),
    /publisherDate: 2025-04-03 is after the download on 2025-04-02/,
  ],
  [
    'two releases of one file',
    (files) => {
      withRelease({})(files);
      files['releases/oil-copy.json'] = { ...release, id: 'oil-copy' };
    },
    /oil-copy\.json, sha256: is the same file as "oil-2025"/,
  ],
  [
    'a section of the law without a source',
    withSection((item) => (item.paragraphs[0]!.cites = [])),
    /act-overview\.json, paragraphs: a section of "petroleum-industry-act" cites a source/,
  ],
  [
    'two sections in one place',
    (files) => {
      withSection()(files);
      files['guide/act-aims.json'] = { ...section, id: 'act-aims' };
    },
    /act-overview\.json, order: 1 is also the place of act-aims/,
  ],
  [
    'an event without a day',
    withEvent((item) => delete item.yearly),
    /annual-return\.json, date: needs a date, a day of the year, the quarter or the month, or a rule/,
  ],
  ['a day that no year has', withEvent({ yearly: '02-30' }), /yearly: is not a day of the year/],
  [
    'an event on two days',
    withEvent({ date: '2025-01-31' }),
    /date: takes the place of "yearly", "quarterly" and "monthly"/,
  ],
  [
    'an event of every month and every year',
    withEvent({ monthly: { day: 31 } }),
    /date: takes the place of "yearly", "quarterly" and "monthly"/,
  ],
  [
    'an event about a topic that does not exist',
    withEvent({ guide: ['act-aims'] }),
    /annual-return\.json, guide\[0\]: unknown guide section "act-aims"/,
  ],
  [
    'an event about a topic that is no law',
    (files) => {
      withSection({ guide: 'methods' })(files);
      withEvent({ guide: ['act-overview'] })(files);
    },
    /annual-return\.json, guide\[0\]: "act-overview" is not about a law or a round/,
  ],
  [
    'an event with a topic twice',
    (files) => {
      withSection()(files);
      withEvent({ guide: ['act-overview', 'act-overview'] })(files);
    },
    /annual-return\.json, guide\[1\]: "act-overview" is listed twice/,
  ],
  [
    'an event of a round that has no blocks',
    withEvent({ round: '2031' }),
    /annual-return\.json, round: no block on record is in the round "2031"/,
  ],
  [
    'a task that belongs to no round',
    withEvent({ task: 'bid' }),
    /annual-return\.json, task: needs the round that it belongs to/,
  ],
  [
    'a renewal in a round',
    withEvent({ task: 'renew', round: '2031' }),
    /annual-return\.json, task: .+"renew" belongs to none/,
  ],
  [
    'a date of the business that comes with a permit',
    (files) => {
      withEvent({ task: 'renew' })(files);
      shop((r) => (r.dates = r.permits[0]!.dates = ['annual-return']))(files);
    },
    /shop\.json, dates: "annual-return" comes with a permit already/,
  ],
  [
    'an event of every quarter and every year',
    withEvent({ quarterly: { day: 30 } }),
    /date: takes the place of "yearly", "quarterly" and "monthly"/,
  ],
  ['a number that no day of a year has', withEvent({ yearly: { day: 366 } }), /yearly\.day: /],
  [
    'a day before the first of a quarter',
    withEvent((item) => {
      delete item.yearly;
      item.quarterly = { day: 0 };
    }),
    /quarterly\.day: counts from 1, or back from -1/,
  ],
  [
    'a day that no month has',
    withEvent((item) => {
      delete item.yearly;
      item.monthly = { day: 32 };
    }),
    /monthly\.day: /,
  ],
  [
    'an event that ends before it starts',
    withEvent({ date: '2025-01-31', endDate: '2025-01-01' }),
    /endDate: needs a date, and is not before it/,
  ],

  // Topics
  [
    'a series that a topic says is not covered',
    gas((series) => series.aliases.push('Price')),
    /topics\/prices\.json, aliases: "price" is also a name in series\/gas\.json, so the site covers it/,
  ],
  [
    'a table that a topic says is not covered',
    withTable({ shortTitle: 'Prices' }),
    /topics\/prices\.json, aliases: "prices" is also a name in tables\/licences-by-type\.json/,
  ],

  // Figures
  [
    'the month',
    crude((series) => (row(series).period = '2025-13')),
    /\[0\]\.period: is not a month/,
  ],
  [
    'the order',
    crude((series) => series.observations.reverse()),
    /2025-02: the months are not in or/,
  ],
  [
    'a repeat',
    crude((s) => s.observations.unshift({ ...row(s) })),
    /2025-01: the month appears twice/,
  ],
  [
    'two series in one place of the list',
    gas((series) => (series.display.order = 1)),
    /display\.order: the place 1 is taken twice/,
  ],
  [
    'a negative figure',
    crude((series) => (row(series).value = -5)),
    /observations\[0\]\.value: Too/,
  ],
  [
    'an absent month',
    gas((series) => series.observations.splice(1, 1)),
    /gas\.json, 2025-02: the month is not listed; add it with the value null/,
  ],
  [
    'an unknown unit',
    crude((series) => (series.unit = 'kbd')),
    /unit: "kbd" is not one of kb\/d, mb\/d, MMSCF/,
  ],
  [
    'a unit of another quantity',
    crude((series) => (series.unit = 'MMSCF')),
    /quantity: a figure in MMSCF is a volume, not a rate/,
  ],
  [
    'a wrong divisor',
    gas((series) => (series.display.divisor = 1)),
    /display: MMSCF is shown as "Bscf\/d" with the divisor 1000 and perDay/,
  ],
  [
    'figures a thousand times too large',
    gas((series) => series.observations.forEach((item) => (item.value! *= 10_000))),
    /gas\.json, 2025-01: 2000000 is too large for a national figure in MMSCF/,
  ],
  ['no figure', crude((series) => (row(series).value = null)), /value: does not fit the status/],
  [
    'a series without months',
    crude((series) => (series.observations = [])),
    /crude\.json, observations: no month has a figure/,
  ],
  [
    'a series without a figure',
    crude((series) => {
      for (const item of series.observations)
        Object.assign(item, { value: null, status: 'missing' });
    }),
    /crude\.json, observations: no month has a figure/,
  ],
  ['a figure marked missing', crude((s) => (row(s).status = 'missing')), /value: does not fit the/],
  [
    'a figure from the future',
    gas((s) => (row(s, 2).period = '2025-05')),
    /2025-05: has a figure, but/,
  ],
  [
    'a part above its whole',
    crude((s) => (row(s).value = 1001)),
    /1001 is larger than combined \(1000/,
  ],
  [
    'a figure for a whole year of which no month is known',
    crude((series) => (series.annual = [inReport(2024, 900)])),
    /crude\.json, annual\[0\]\.year: no month of 2024 has a figure to compare it with/,
  ],
  [
    'a figure for a whole year in another unit',
    // 210 in the middle of three months are 2,520 in twelve.
    gas((series) => (series.annual = [inReport(2025, 2.5, { source: 'gas' })])),
    /gas\.json, annual\[0\]\.value: 2\.5 is far from what the months give \(2520\)/,
  ],
  [
    'two figures for one year',
    crude((series) => (series.annual = [inReport(2025, 900), inReport(2025, 910)])),
    /annual\[1\]\.year: the years are not in order, or one is there twice/,
  ],
  [
    'a figure for a whole year from a report that is only linked',
    crude((series) => (series.annual = [inReport(2025, 900, { source: 'operator' })])),
    /annual\[0\]\.source: the terms policy of "operator" is "link", which does not allow figures/,
  ],
  [
    'a sudden change',
    gas((series) => (row(series, 1).value = 281)),
    /281 differs by more than 40%/,
  ],
  ['a needed series', (files) => delete files['series/gas.json'], /gas\.json: the dashboard needs/],
  [
    'a month outside the release',
    (files) => {
      files['releases/oil-2025.json'] = release;
      crude((series) => series.observations.forEach((item) => (item.release = release.id)))(files);
    },
    /crude\.json, 2025-02: the release "oil-2025" does not cover this month/,
  ],
  [
    'a figure without its release',
    (files) => {
      files['releases/oil-2025.json'] = release;
      crude((series) => (row(series).release = release.id))(files);
    },
    /crude\.json, 2025-02: the figure names no release/,
  ],
  [
    'a new series without releases',
    (files) => {
      (files['site.json'] as Entity.Site).awaitingRelease = ['combined', 'crude', 'domestic'];
    },
    /series\/gas\.json, observations: the figures name no release; load them from their file/,
  ],
  [
    'an unknown series that waits for its release',
    (files) => (files['site.json'] as Entity.Site).awaitingRelease?.push('coal'),
    /site\.json, awaitingRelease\[4\]: unknown series "coal"/,
  ],
];

const problemsOf = (files: DataFiles, today?: string): string[] => {
  try {
    validate(files, today);
    return [];
  } catch (error) {
    if (error instanceof DataError) return error.problems;
    throw error;
  }
};

test('the made-up data is valid', () => {
  assert.deepEqual(problemsOf(makeFiles()), []);
});

for (const [name, edit, problem] of faults)
  test(`a fault is named with its file: ${name}`, () => {
    const files = makeFiles();
    edit(files);
    const problems = problemsOf(files);
    assert.ok(
      problems.some((item) => problem.test(item)),
      problems.join('\n') || 'no problem was found',
    );
  });

test('a mistyped year in checkedOn does not let in a figure for a month to come', () => {
  const files = makeFiles();
  change<Entity.Site>(files, 'site.json', (site) => (site.checkedOn = '2026-04-02'));
  gas((series) =>
    series.observations.push(
      { period: '2025-04', value: null, status: 'missing' },
      { period: '2025-05', value: 230, status: 'reported' },
    ),
  )(files);
  assert.deepEqual(problemsOf(files, '2025-04-03'), [
    'site.json, checkedOn: 2026-04-02 is in the future',
  ]);
  assert.deepEqual(problemsOf(files, '2026-04-02'), []);
});

test('a month before the newest figure was skipped and is not still to come', () => {
  const files = makeFiles();
  gas((series) => Object.assign(row(series, 1), { value: null, status: 'not_yet_published' }))(
    files,
  );
  const problem =
    'series/gas.json, 2025-02: is still to come, but 2025-03 has a figure; a month that was skipped is "missing"';
  assert.ok(problemsOf(files).includes(problem), problemsOf(files).join('\n'));
});

test('dates that lie ahead are not limited', () => {
  const files = makeFiles();
  withEvent((item) => {
    delete item.yearly;
    item.date = '2999-01-31';
  })(files);
  withFees({ effectiveOn: '2999-01-01' })(files);
  alpha((asset) => (asset.reviewBy = '2999-01-01'))(files);
  assert.deepEqual(problemsOf(files, '2025-04-02'), []);
});

test('a permitted exception passes', () => {
  const files = makeFiles();
  gas((series) => Object.assign(row(series, 1), { value: 290, note: 'A plant opened.' }))(files);
  alpha((asset) => Object.assign(asset, { status: 'idle', statusAsOf: '2025-01-01' }))(files);
  alpha((asset) => (asset.point = [6.9, 5.05]))(files); // Just outside the simplified border.
  files['assets/beta.json'] = {
    ...(files['assets/alpha.json'] as Entity.Asset),
    ...{ id: 'beta', name: 'Beta', aliases: [], states: [], offshore: true },
    point: [7.9, 4.1], // At the mouth of a river, just inside the simplified border.
  };
  shop((route) => (route.promise = 'Costs < 5 and > 3 are fine.'))(files);
  assert.deepEqual(problemsOf(files), []);
});

test('one record of every kind passes', () => {
  const files = makeFiles();
  withStatutoryCost()(files);
  withEvent()(files);
  withSection()(files);
  withRelease({ covers: { from: '2025-01', to: '2025-03' } })(files);
  withTable({ covers: { from: '2025-01', to: '2025-03' } })(files);
  change<Entity.Table>(files, 'tables/licences-by-type.json', (item) => delete item.asOf);
  files['sources/rounds.json'] = {
    ...(files['sources/oil.json'] as Entity.Source),
    id: 'rounds',
    url: 'https://publisher.example/rounds',
    terms: {
      ...(files['sources/oil.json'] as Entity.Source).terms,
      policy: 'publish',
      status: 'stated',
      statement: 'Reuse is allowed with a link to https://publisher.example/terms',
    },
  };
  withBlock({ source: 'rounds' })(files);
  alpha((asset) => {
    Object.assign(asset, { status: 'operating', statusAsOf: '2025-01-31' });
    evidence(asset).date = '2025-01-31';
  })(files);
  assert.deepEqual(problemsOf(files), []);
});

test('the releases of a table cover its months together', () => {
  const files = makeFiles();
  withRelease({ covers: { from: '2025-01', to: '2025-02' } })(files);
  files['releases/oil-march.json'] = march;
  withTable(byMonth)(files);
  assert.deepEqual(problemsOf(files), []);
});

test('a series with stricter terms makes a table strict that repeats it', () => {
  const files = makeFiles();
  for (const [id, policy] of [
    ['gas', 'aggregates'],
    ['oil', 'publish'],
  ] as const)
    change<Entity.Source>(files, `sources/${id}.json`, ({ terms }) =>
      Object.assign(terms, { policy, status: 'stated', statement: 'Reuse is allowed.' }),
    );
  withRelease({ covers: { from: '2025-01', to: '2025-03' } })(files);
  files['releases/oil-march.json'] = march;
  const named = (series: string) =>
    withTable((item) => {
      byMonth(item);
      item.title = 'Oil of Rivers';
      item.columns[1]!.series = series;
    });
  named('crude')(files);
  assert.deepEqual(problemsOf(files), []);
  named('gas')(files);
  assert.match(problemsOf(files).join(), /title: "Oil of Rivers" names a single state/);
});

test('the site may name a web page or a mail address as its contact', () => {
  const problemsWith = (address: string) => {
    const files = makeFiles();
    change<Entity.Site>(files, 'site.json', (site) => {
      site.contact = { label: 'Report a mistake', url: address };
    });
    return problemsOf(files);
  };
  for (const address of ['https://site.example/contact', 'mailto:desk@site.example'])
    assert.deepEqual(problemsWith(address), []);
  for (const address of ['http://site.example', 'mailto:', 'mailto:a@site.example?cc=b@c.example'])
    assert.deepEqual(problemsWith(address), [
      'site.json, contact.url: is not an https address or a mailto address',
    ]);
});

test('a route may leave out its totals when a cost is a quote', () => {
  const files = makeFiles();
  shop((route) => {
    route.costs[0] = { id: 'rent', label: 'Rent of a yard', basis: 'quote', note: 'Ask owners.' };
    delete route.startup;
    delete route.workingCapital;
    delete route.workingCapitalBasis;
  })(files);
  assert.deepEqual(problemsOf(files), []);
});

test('sources and fee rows without a use are listed apart from the problems', () => {
  const files = makeFiles();
  alpha((asset) => (evidence(asset).source = 'oil'))(files);
  assert.deepEqual(check(files).problems, []);
  assert.deepEqual(check(files).unused, [
    { file: 'sources/operator.json', field: '', message: 'no record cites this source' },
  ]);
  // The broken record may be the one that cites the source.
  alpha((asset) => (asset.name = ''))(files);
  assert.deepEqual(check(files).unused, []);
});

test('a shared name is reported for both records', () => {
  const files = makeFiles();
  crude((series) => series.aliases.push('gross gas production'))(files);
  assert.deepEqual(problemsOf(files), [
    'series/gas.json, aliases: "gross gas production" is also a name of crude',
    'series/crude.json, aliases: "gross gas production" is also a name of gas',
  ]);
});

test('every problem is listed at once, and a broken record causes no others', () => {
  const files = makeFiles();
  crude((series) => (series.unit = ''))(files);
  alpha((asset) => (asset.layer = 'nope'))(files);
  oilReport((source) => Reflect.deleteProperty(source, 'gaps'))(files);
  assert.deepEqual(problemsOf(files), [
    'series/crude.json, unit: is empty',
    'sources/oil.json, gaps: is missing',
    'assets/alpha.json, layer: unknown layer "nope"',
  ]);
});
