import assert from 'node:assert/strict';
import test from 'node:test';
import { siteData } from '../../../src/data/dataset.ts';
import { creditFor, TermsError, type JsonFile } from '../../../src/data/publish/publication.ts';
import { publishFiles } from '../../../src/data/publish/publish.ts';
import { validate } from '../../../src/data/validate.ts';
import { unpackMeasure, type PackedMeasure } from '../../../src/shared/packed.ts';
import { shownMeasures } from '../../../src/shared/shown.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles } from '../../fixtures/data.ts';

const release: Entity.Release = {
  id: 'gas-q1',
  source: 'gas',
  title: 'Gas report, first quarter',
  fileUrl: 'https://publisher.example/gas-q1.pdf',
  sha256: 'a'.repeat(64),
  bytes: 10,
  mediaType: 'application/pdf',
  retrievedOn: '2025-04-01',
  covers: { from: '2025-01', to: '2025-03' },
  extractor: 'publisher',
};
const table: Entity.Table = {
  id: 'gas-buyers',
  title: 'Buyers of gas by type',
  shortTitle: 'Gas buyers',
  group: 'Test group',
  aliases: [],
  source: 'gas',
  release: release.id,
  asOf: '2025-03-01',
  description: 'How many buyers there are.',
  notes: [],
  columns: [
    { id: 'type', label: 'Type', type: 'text' },
    { id: 'share', label: 'Share', type: 'share', unit: '%' },
  ],
  rows: [
    ['Power', 60],
    ['Homes "and" shops', null],
  ],
  checkedOn: '2025-04-01',
};

/** The made-up data with a release behind the gas series, a table and a revised figure. */
function makePublished() {
  const files = makeFiles();
  files['releases/gas-q1.json'] = release;
  files['tables/gas-buyers.json'] = structuredClone(table);
  change<Entity.Series>(files, 'series/gas.json', ({ observations }) => {
    for (const row of observations) row.release = release.id;
    Object.assign(observations[2]!, {
      status: 'revised',
      note: 'A plant opened.',
      revisionNote: 'First published as 219 MMSCF. Settled.',
    });
    observations.push({ period: '2025-04', value: null, status: 'not_yet_published' });
  });
  const data = siteData(validate(files));
  return data;
}
const json = (files: Map<string, string>, path: string): Record<string, unknown> =>
  JSON.parse(files.get(`/data/v1/${path}`) ?? '') as Record<string, unknown>;

test('each series, derived measure and table has a JSON and a CSV file, and the index lists them', () => {
  const files = publishFiles(makePublished());
  const { series, derived, tables, checkedOn, credit, rule } = json(files, 'index.json') as {
    checkedOn: string;
    credit: string;
    rule: string;
    series: ({ id: string; files: Record<string, string> } & Record<string, unknown>)[];
    derived: ({ id: string; files: Record<string, string> } & Record<string, unknown>)[];
    tables: ({ id: string; files: Record<string, string> } & Record<string, unknown>)[];
  };
  assert.deepEqual([checkedOn, credit, rule], ['2025-04-02', 'Test publisher', 'aggregates']);
  // Other publications, such as the dates for a calendar program, have files of their own.
  assert.deepEqual(
    [...files.keys()]
      .filter((path) => /^\/data\/v1\/(series|derived|tables)\//.test(path))
      .toSorted(),
    [...series, ...derived, ...tables].flatMap((item) => Object.values(item.files)).toSorted(),
  );
  assert.deepEqual(
    series.map(({ id }) => id),
    ['combined', 'crude', 'domestic', 'gas'],
  );
  assert.deepEqual(series[3], {
    id: 'gas',
    name: 'Gross gas production',
    unit: 'MMSCF',
    group: 'Test group',
    quantity: 'volume',
    from: '2025-01',
    to: '2025-03',
    figures: 3,
    statuses: { reported: 2, revised: 1, not_yet_published: 1 },
    lagDays: 10,
    next: { period: '2025-04', on: '2025-05-10' },
    rule: 'aggregates',
    credit: 'Test publisher',
    files: { json: '/data/v1/series/gas.json', csv: '/data/v1/series/gas.csv' },
  });
  assert.deepEqual(
    derived.map(({ id, files: own }) => [id, own['csv']]),
    ['condensate', 'condensate-share', 'domestic-share'].map((id) => [
      id,
      `/data/v1/derived/${id}.csv`,
    ]),
  );
  assert.deepEqual(tables, [
    {
      id: 'gas-buyers',
      title: 'Buyers of gas by type',
      group: 'Test group',
      asOf: '2025-03-01',
      rows: 2,
      checkedOn: '2025-04-01',
      rule: 'aggregates',
      credit: 'Test publisher',
      files: { json: '/data/v1/tables/gas-buyers.json', csv: '/data/v1/tables/gas-buyers.csv' },
    },
  ]);
});

test('the index names no day for a publisher that gives none', () => {
  const data = makePublished();
  for (const series of data.series) series.cadence = { lookAfterDays: 10 };
  const { series } = json(publishFiles(data), 'index.json') as {
    series: { id: string; lagDays: unknown; next: unknown }[];
  };
  const gas = series.find(({ id }) => id === 'gas');
  assert.deepEqual([gas?.lagDays, gas?.next], [null, { period: '2025-04', on: null }]);
});

test('each measure has a file as the pages show it, also one that the site works out', () => {
  const data = makePublished();
  const files = publishFiles(data);
  const measures = [...shownMeasures(data).values()];
  assert.deepEqual(
    [...files.keys()].filter((path) => path.startsWith('/data/v1/shown/')).toSorted(),
    measures.map(({ id }) => `/data/v1/shown/${id}.json`).toSorted(),
  );
  assert.ok(measures.some(({ formula }) => formula));
  for (const measure of measures) {
    const file = json(files, `shown/${measure.id}.json`);
    assert.deepEqual([file['credit'], file['rule']], ['Test publisher', 'aggregates']);
    assert.deepEqual(unpackMeasure(file['measure'] as PackedMeasure), measure);
  }
});

test('the file of a derived measure has both of the figures behind each result', () => {
  const data = makePublished();
  const files = publishFiles(data);
  const observationsOf = (id: string) =>
    data.series.find((series) => series.id === id)?.observations ?? [];
  const [domestic, gas] = [observationsOf('domestic'), observationsOf('gas')];
  const [head = '', ...rows] = (files.get('/data/v1/derived/domestic-share.csv') ?? '').split(
    '\r\n',
  );
  assert.match(head, /"status","[^"]+ \(MMSCF\)","[^"]+ \(MMSCF\)","note","source"/);
  const { observations, formula, releases } = json(files, 'derived/domestic-share.json') as {
    observations: Entity.Observation[];
    formula: unknown;
    releases: { id: string }[];
  };
  assert.deepEqual(formula, { kind: 'share', part: 'domestic', whole: 'gas' });
  assert.deepEqual(
    releases.map(({ id }) => id),
    [release.id],
  );
  assert.ok(observations.some(({ value }) => value !== null));
  for (const [index, { period, value }] of observations.entries()) {
    const [part, whole] = [domestic, gas].map(
      (months) => months.find((month) => month.period === period)?.value ?? null,
    );
    const cells = (rows[index] ?? '').split(',').map((cell) => cell.replaceAll('"', ''));
    assert.equal(cells[0], period);
    assert.deepEqual(
      [cells[4], cells[5]],
      [part, whole].map((figure) => String(figure ?? '')),
    );
    if (value !== null && part && whole)
      assert.ok(Math.abs(value - (part / whole) * 100) < 0.01, period);
  }
});

test('a CSV file says where each figure is from', () => {
  const files = publishFiles(makePublished());
  const lines = files.get('/data/v1/series/gas.csv')?.split('\r\n') ?? [];
  const from = '"Test publisher, Gas report, first quarter","https://publisher.example/gas-q1.pdf"';
  assert.deepEqual(
    [lines[0], lines[1], lines[3], lines[4]],
    [
      '\uFEFF"period","value","unit","status","note","source","source_url","checked_on"',
      `"2025-01","200","MMSCF","reported","",${from},"2025-04-01"`,
      `"2025-03","220","MMSCF","revised","A plant opened. First published as 219 MMSCF. Settled.",${from},"2025-04-01"`,
      // A month without a figure names no file, so the source stands in for it.
      '"2025-04","","MMSCF","not_yet_published","","Test publisher, Gas report","https://publisher.example/gas","2025-04-02"',
    ],
  );
  assert.equal(
    files.get('/data/v1/tables/gas-buyers.csv'),
    [
      '\uFEFF"Type","Share (%)","figures_for","note","source","source_url","checked_on"',
      `"Power","60","2025-03-01","",${from},"2025-04-01"`,
      `"Homes ""and"" shops","","2025-03-01","",${from},"2025-04-01"`,
      '',
    ].join('\r\n'),
  );
  const summed = makePublished();
  Object.assign(summed.tables[0]!, { lastRow: 'total', notes: ['Counted by hand.'] });
  assert.match(
    publishFiles(summed).get('/data/v1/tables/gas-buyers.csv') ?? '',
    /"60","2025-03-01","Counted by hand\."[^\n]*\n[^\n]*"","2025-03-01","This row is the total of the rows above\. Counted by hand\."/,
  );
  Object.assign(summed.tables[0]!, { lastRow: 'year' });
  assert.match(
    publishFiles(summed).get('/data/v1/tables/gas-buyers.csv') ?? '',
    /"This row is for the whole year: averages weighted by the days in each month, and [^"]+\. Counted by hand\."/,
  );
  const years = makePublished();
  delete years.tables[0]!.asOf;
  Object.assign(years.tables[0]!, {
    covers: { from: '2025-01', to: '2025-03' },
    notes: ['Counted by hand.', 'Corrected on 4 April 2025. One was left out.'],
  });
  assert.match(
    publishFiles(years).get('/data/v1/tables/gas-buyers.csv') ?? '',
    /"60","2025-01 to 2025-03","Counted by hand\. Corrected on 4 April 2025\. One was left out\."/,
  );
});

test('a table with figures of several publishers and files credits each of them', () => {
  const data = makePublished();
  const [oil, gas] = ['oil', 'gas'].map((id) => data.sources.find((item) => item.id === id));
  assert.ok(oil && gas);
  oil.terms.attribution = 'Oil office';
  Object.assign(oil, { publisher: 'Oil office', checkedOn: '2025-04-01' });
  const makeRelease = (id: string, source: string, month: string): Entity.Release => ({
    ...release,
    ...{ id, source, title: id, fileUrl: `https://publisher.example/${id}` },
    covers: { from: month, to: month },
    retrievedOn: '2025-04-02',
  });
  data.releases.push(
    makeRelease('gas-january', 'gas', '2025-01'),
    makeRelease('gas-february', 'gas', '2025-02'),
    makeRelease('oil-january', 'oil', '2025-01'),
    makeRelease('oil-march', 'oil', '2025-03'),
  );
  const crude = data.series.find(({ id }) => id === 'crude');
  crude!.observations[0]!.release = 'oil-january';
  crude!.observations[2]!.release = 'oil-march';
  data.tables = [
    {
      ...table,
      release: 'gas-february',
      rowReleases: ['gas-january', 'gas-february'],
      covers: { from: '2025-01', to: '2025-02' },
      columns: [
        { id: 'month', label: 'Month', type: 'text' },
        { id: 'crude', label: 'Crude', type: 'number', series: 'crude' },
        { id: 'gas', label: 'Gas', type: 'number' },
      ],
      rows: [
        ['2025-01', 1400, 9],
        ['2025-02', null, 8],
      ],
    },
  ];
  delete data.tables[0]!.asOf;
  const files = publishFiles(data);
  const about = json(files, 'tables/gas-buyers.json');
  assert.equal(about['credit'], 'Oil office; Test publisher');
  assert.deepEqual(
    (about['sources'] as { id: string }[]).map(({ id }) => id),
    ['oil', 'gas'],
  );
  // The file of March gave no figure of this table.
  assert.deepEqual(
    (about['releases'] as { id: string }[]).map(({ id }) => id),
    ['oil-january', 'gas-january', 'gas-february'],
  );
  assert.deepEqual([about['source'], about['release']], [undefined, undefined]);
  const [listed] = json(files, 'index.json')['tables'] as { credit: string }[];
  assert.equal(listed?.credit, 'Oil office; Test publisher');

  const lines = files.get('/data/v1/tables/gas-buyers.csv')?.split('\r\n') ?? [];
  assert.ok(
    lines[1]?.endsWith(
      '"Oil office, oil-january; Test publisher, gas-january","https://publisher.example/oil-january; https://publisher.example/gas-january","2025-04-02"',
    ),
    lines[1],
  );
  assert.ok(
    lines[2]?.endsWith(
      '"Test publisher, gas-february","https://publisher.example/gas-february","2025-04-02"',
    ),
    lines[2],
  );
});

test('a table from several files says for each row which file it is from', () => {
  const data = makePublished();
  data.releases.push({
    ...release,
    id: 'gas-2024',
    title: 'Gas report, 2024',
    fileUrl: 'https://publisher.example/gas-2024.pdf',
    sha256: 'b'.repeat(64),
    retrievedOn: '2025-03-01',
    covers: { from: '2024-01', to: '2024-12' },
  });
  data.tables[0]!.rowReleases = ['gas-2024', release.id];
  const files = publishFiles(data);
  assert.deepEqual(files.get('/data/v1/tables/gas-buyers.csv')?.split('\r\n').slice(1, 3), [
    '"Power","60","2024-01 to 2024-12","","Test publisher, Gas report, 2024","https://publisher.example/gas-2024.pdf","2025-03-01"',
    '"Homes ""and"" shops","","2025-01 to 2025-03","","Test publisher, Gas report, first quarter","https://publisher.example/gas-q1.pdf","2025-04-01"',
  ]);
  const { releases, rowReleases } = json(files, 'tables/gas-buyers.json');
  assert.deepEqual(rowReleases, ['gas-2024', 'gas-q1']);
  assert.deepEqual(
    (releases as Entity.Release[]).map(({ id }) => id),
    ['gas-q1', 'gas-2024'],
  );
});

test('a table names the files of its columns, and the rows name them in the same order', () => {
  const data = makePublished();
  data.releases.push({
    ...release,
    id: 'gas-review',
    title: 'Gas review',
    fileUrl: 'https://publisher.example/gas-review.pdf',
    sha256: 'c'.repeat(64),
    retrievedOn: '2025-03-01',
  });
  data.tables[0]!.columns[1]!.releases = ['gas-review', release.id];
  const files = publishFiles(data);
  assert.deepEqual(files.get('/data/v1/tables/gas-buyers.csv')?.split('\r\n').slice(1, 3), [
    '"Power","60","2025-03-01","","Test publisher, Gas review; Test publisher, Gas report, first quarter","https://publisher.example/gas-review.pdf; https://publisher.example/gas-q1.pdf","2025-03-01"',
    '"Homes ""and"" shops","","2025-03-01","","Test publisher, Gas report, first quarter","https://publisher.example/gas-q1.pdf","2025-04-01"',
  ]);
  const { releases } = json(files, 'tables/gas-buyers.json');
  assert.deepEqual(
    (releases as Entity.Release[]).map(({ id }) => id),
    ['gas-q1', 'gas-review'],
  );
});

test('a JSON file has the description, the credit and the files of the publisher', () => {
  const files = publishFiles(makePublished());
  const { observations, releases, sources, credit, rule, unit } = json(files, 'series/gas.json');
  assert.deepEqual([credit, rule, unit], ['Test publisher', 'aggregates', 'MMSCF']);
  assert.equal((observations as unknown[]).length, 4);
  assert.deepEqual(sources, [
    {
      id: 'gas',
      title: 'Gas report',
      publisher: 'Test publisher',
      url: 'https://publisher.example/gas',
      checkedOn: '2025-04-02',
    },
  ]);
  assert.deepEqual(releases, [
    {
      id: 'gas-q1',
      source: 'gas',
      title: 'Gas report, first quarter',
      fileUrl: 'https://publisher.example/gas-q1.pdf',
      sha256: 'a'.repeat(64),
      retrievedOn: '2025-04-01',
      covers: { from: '2025-01', to: '2025-03' },
    },
  ]);
  assert.deepEqual(json(files, 'tables/gas-buyers.json')['rows'], table.rows);
});

// ---------- What each rule forbids ----------

const withPolicy = (policy: Entity.Source['terms']['policy'], attribution = 'Owner') => {
  const source = structuredClone(makeFiles()['sources/gas.json']) as Entity.Source;
  source.terms.policy = policy;
  source.terms.attribution = attribution;
  return source;
};

test('the rule "link" allows no figures at all', () => {
  const data = { sources: [withPolicy('link')] };
  assert.throws(() => creditFor(data, ['gas'], 'aggregates'), TermsError);
  assert.throws(
    () => creditFor(data, ['gas'], 'rows'),
    /The terms policy of "gas" is "link", which does not allow single rows/,
  );
});

test('the rule "aggregates" allows national figures and no single rows', () => {
  const data = { sources: [withPolicy('aggregates')] };
  assert.equal(creditFor(data, ['gas'], 'aggregates').rule, 'aggregates');
  assert.throws(
    () => creditFor(data, ['gas'], 'rows'),
    /The terms policy of "gas" is "aggregates", which does not allow single rows/,
  );
});

test('the rule "publish" allows both', () => {
  const data = { sources: [withPolicy('publish')] };
  assert.equal(creditFor(data, ['gas'], 'aggregates').rule, 'publish');
  assert.deepEqual(creditFor(data, ['gas'], 'rows').credit, 'Owner');
});

test('with several sources, the strictest rule counts and each owner is named once', () => {
  const sources = [
    withPolicy('publish'),
    { ...withPolicy('aggregates', 'Regulator'), id: 'oil' },
    { ...withPolicy('publish'), id: 'map' },
  ];
  const { credit, rule } = creditFor({ sources }, ['gas', 'oil', 'map', 'gas'], 'aggregates');
  assert.deepEqual([credit, rule], ['Owner; Regulator', 'aggregates']);
  assert.throws(() => creditFor({ sources }, ['gas', 'oil'], 'rows'), /"oil" is "aggregates"/);
  assert.throws(() => creditFor({ sources }, ['nobody'], 'aggregates'), /no source "nobody"/);
  assert.throws(() => creditFor({ sources }, [], 'aggregates'), /need a source/);
});

test('data that a rule forbids is refused, even when nothing checked it before', () => {
  const linkOnly = makePublished();
  linkOnly.sources.find(({ id }) => id === 'gas')!.terms.policy = 'link';
  assert.throws(
    () => publishFiles(linkOnly),
    /TermsError: .*series\/gas\.json, source: the terms policy of "gas" is "link"/s,
  );
  const oneRowPerState = makePublished();
  oneRowPerState.tables[0]!.rows.push(['Rivers', 20]);
  assert.throws(
    () => publishFiles(oneRowPerState),
    /tables\/gas-buyers\.json, rows\[2\]\[0\]: "Rivers" names a single state/,
  );
});

test('a JSON file has a credit and a rule, or says that it holds no figures', () => {
  const data = makePublished();
  const publish = (content: unknown, path = 'x.json') =>
    publishFiles(data, { own: () => ({ [path]: content as JsonFile }) }).size;
  assert.equal(publish({ credit: 'Test publisher', rule: 'aggregates', months: [] }), 1);
  assert.equal(publish({ credit: null, words: ['a'] }), 1);
  for (const content of [
    data.series.map(({ observations }) => observations),
    { months: [] },
    { credit: 'Test publisher' },
    { credit: ' ', rule: 'aggregates' },
  ])
    assert.throws(() => publish(content), /TermsError: .*"own" makes "x\.json" without a credit/);
  assert.throws(() => publish('[1]'), /"x\.json" from the wrong kind of content/);
  assert.throws(() => publish({ credit: null }, 'x.csv'), /"x\.csv" from the wrong kind/);
  assert.equal(publish({ credit: null, type: 'FeatureCollection' }, 'x.geojson'), 1);
  assert.throws(() => publish('BEGIN:VCALENDAR', 'x.geojson'), /"x\.geojson" from the wrong kind/);
  assert.equal(publish('BEGIN:VCALENDAR', 'x.ics'), 1);
});

test('the name of a file is safe and used once', () => {
  const data = makePublished();
  const publish = (...paths: string[]) =>
    publishFiles(
      data,
      Object.fromEntries(paths.map((path, index) => [`p${index}`, () => ({ [path]: 'text' })])),
    );
  assert.deepEqual([...publish('a/b.csv')], [['/data/v1/a/b.csv', 'text']]);
  assert.throws(() => publish('a.csv', 'a.csv'), /Two publications make "a\.csv"/);
  for (const path of ['../a.json', '/a.json', 'a.html', 'A.json', 'a'])
    assert.throws(() => publish(path), /is not a file name/, path);
});
