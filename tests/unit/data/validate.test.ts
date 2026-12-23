import assert from 'node:assert/strict';
import test from 'node:test';
import { DataError, validate, type DataFiles } from '../../../src/data/validate.ts';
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
const feeTable: Entity.FeeTable = {
  id: 'registry-fees',
  title: 'Fees',
  authority: 'Registry',
  source: 'registry',
  retrievedOn: '2025-04-02',
  currency: 'NGN',
  rows: [{ id: 'basic', group: 'All', item: 'Registration', amount: 10_000 }],
};
const block: Entity.Block = {
  id: 'block-1',
  name: 'Block 1',
  round: '2025',
  terrain: 'Onshore',
  basin: 'Test basin',
  status: 'Open',
  source: 'oil',
};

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
  ['a line break', crude((series) => (series.method = 'a\nb')), /method: contains a line break/],
  [
    'an unclosed tag',
    shop((route) => (route.promise = 'x <img src=x')),
    /promise: contains an HTML/,
  ],
  ['a closing tag', shop((route) => (route.promise = '</b>')), /promise: contains an HTML tag/],
  ['a tag in a link', oilReport((s) => (s.url = 'https://a.example/<b>')), /url: is not an https/],
  [
    'an impossible date',
    oilReport((s) => (s.checkedOn = '2025-02-30')),
    /checkedOn: is not a date/,
  ],
  ['an id with capitals', crude((series) => (series.source = 'Oil')), /source: is not an id/],

  // References
  ['the source of a series', crude((series) => (series.source = 'nope')), /unknown source "nope"/],
  ['a prototype name', crude((s) => (s.source = 'constructor')), /unknown source "constructor"/],
  ['the whole of a part', crude((series) => (series.partOf = 'nope')), /unknown series "nope"/],
  ['a release', crude((series) => (row(series).release = 'nope')), /2025-01, release: unknown rel/],
  ['a layer', alpha((asset) => (asset.layer = 'nope')), /layer: unknown layer "nope"/],
  ['the target on the map', shop((r) => (r.atlasTarget = 'nope')), /atlasTarget: "nope" is not an/],
  [
    'the source of a permit',
    shop((r) => (r.permits[0]!.source = 'nope')),
    /permits\[0\]\.source: unk/,
  ],
  [
    'a fee table',
    shop((route) => (route.permits[0]!.fee = { table: 'nope', row: 'basic' })),
    /permits\[0\]\.fee\.table: unknown fee table/,
  ],
  [
    'a related term',
    inFile<Entity.Term>('glossary/mmscf.json')((term) => term.related.push('nope')),
    /related\[0\]: unknown glossary term/,
  ],
  [
    'a link to an asset',
    inFile<Entity.Topic>('topics/prices.json')((topic) => (topic.nearest[0]!.href = '#atlas/x')),
    /nearest\[0\]\.href: "#atlas\/x" leads nowhere/,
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
    'two names for one publisher',
    oilReport((source) => (source.publisher = 'Another')),
    /publisher: "publisher" is "Test publisher" in another source|is "Another" in another source/,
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
    /fees\/registry-fees\.json, source: .* does not allow single rows/,
  ],
  [
    'single rows from an aggregates-only source',
    (files) => (files['blocks/block-1.json'] = block),
    /blocks\/block-1\.json, source: .* "aggregates", which does not allow single rows/,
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
    'two layers of one colour',
    terminal((layers) => layers.push({ ...layers[0]!, id: 'field', shape: 'star' })),
    /layers\.json, \[1\]\.colour: is the same as for terminal/,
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
  ['an onshore asset without a state', alpha((asset) => (asset.states = [])), /needs a state/],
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
    shop((r) => (r.startup.low = 1)),
    /startup\.low: is 1, but the costs add up to 1,0/,
  ],
  [
    'a reversed range',
    shop((r) => (r.workingCapital.low = 1e9)),
    /workingCapital: the low amount is/,
  ],
  [
    'a fee without a source',
    shop((r) => (cost(r).basis = 'statutory')),
    /"statutory" needs a source/,
  ],
  ['an absent step', shop((route) => route.steps.pop()), /needs a step with the id "intelligence"/],
  [
    'two costs with one id',
    shop((route) => (cost(route).id = 'stock')),
    /costs\[1\]\.id: "stock" is/,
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
    'a negative figure',
    crude((series) => (row(series).value = -5)),
    /observations\[0\]\.value: Too/,
  ],
  ['no figure', crude((series) => (row(series).value = null)), /value: does not fit the status/],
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
];

const problemsOf = (files: DataFiles): string[] => {
  try {
    validate(files);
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

test('a permitted exception passes', () => {
  const files = makeFiles();
  gas((series) => Object.assign(row(series, 1), { value: 290, note: 'A plant opened.' }))(files);
  alpha((asset) => Object.assign(asset, { status: 'idle', statusAsOf: '2025-01-01' }))(files);
  alpha((asset) => (asset.point = [6.9, 5.05]))(files); // Just outside the simplified border.
  shop((route) => (route.promise = 'Costs < 5 and > 3 are fine.'))(files);
  assert.deepEqual(problemsOf(files), []);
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
