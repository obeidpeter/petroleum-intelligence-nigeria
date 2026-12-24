import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import {
  compare,
  type ExtractedDocument,
  type ExtractedObservation,
  type ExtractedTable,
  type Extractor,
} from '../../../scripts/ingest/extractor.ts';
import { root } from '../../../scripts/lib/bundle.ts';
import { describeIngest } from '../../../scripts/lib/ingest-report.ts';
import { ingest, type IngestOptions } from '../../../scripts/lib/ingest.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { readDataFiles } from '../../../src/data/load.ts';
import type { DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles, writeDataFiles } from '../../fixtures/data.ts';

type Figure = [period: string, value: number | null, status?: Entity.Observation['status']];
const gas = (...figures: Figure[]): ExtractedObservation[] =>
  figures.map(([period, value, status = value === null ? 'missing' : 'reported']) => ({
    series: 'gas',
    period,
    value,
    status,
  }));

/** What a file gives, written into the file itself as JSON. */
interface Content extends Partial<Pick<ExtractedDocument, 'observations' | 'tables'>> {
  name?: string;
  covers?: Entity.Release['covers'];
  publisherDate?: string;
}
const makeFile = ({ name = 'gas.json', ...content }: Content) =>
  toInputFile(name, Buffer.from(JSON.stringify(content)));

const passed = compare('Same', [{ at: 'a', found: 1, expected: 1 }], 0, { unit: 'MMSCF' });
const stub: Extractor = {
  title: 'Stub',
  read: (files) => ({
    checks: [passed],
    documents: files.map((file) => {
      const content = JSON.parse(file.bytes.toString()) as Content;
      const { covers = { from: '2025-01', to: '2025-03' }, publisherDate, ...rest } = content;
      return {
        file,
        release: {
          id: 'gas-q1',
          source: 'gas',
          title: 'Gas report',
          covers,
          ...(publisherDate && { publisherDate }),
        },
        ...rest,
      };
    }),
  }),
};

/** A folder with the made-up data. run() loads files into it and gives the result. */
async function setUp(t: TestContext, edit: (files: DataFiles) => unknown = () => {}) {
  const folder = await mkdtemp(join(tmpdir(), 'ingest-'));
  t.after(() => rm(folder, { recursive: true }));
  const files = makeFiles();
  edit(files);
  await writeDataFiles(folder, files);
  return {
    folder,
    data: () => readDataFiles(folder),
    run: (contents: Content[], options: Partial<IngestOptions> = {}) =>
      ingest({
        folder,
        id: 'stub',
        extractor: stub,
        files: contents.map(makeFile),
        urls: contents.map((_, index) => `https://publisher.example/${index}.json`),
        retrieved: '2025-04-03',
        today: '2025-04-04',
        write: true,
        ...options,
      }),
  };
}
const rows = (files: DataFiles, series = 'gas') =>
  (files[`series/${series}.json`] as Entity.Series).observations;
const q1: Content = { observations: gas(['2025-01', 200], ['2025-02', 210], ['2025-03', 220]) };

test('a new file gets a release record, and the figures name it', async (t) => {
  const { run, data } = await setUp(t);
  const { problems, written, files } = await run([q1]);
  assert.deepEqual(problems, []);
  assert.deepEqual(written, ['series/gas.json', 'releases/gas-q1.json', 'site.json']);
  const after = await data();
  assert.deepEqual(after['releases/gas-q1.json'], {
    id: 'gas-q1',
    source: 'gas',
    title: 'Gas report',
    fileUrl: 'https://publisher.example/0.json',
    sha256: files[0]?.sha256,
    bytes: makeFile(q1).bytes.length,
    mediaType: 'application/json',
    retrievedOn: '2025-04-03',
    covers: { from: '2025-01', to: '2025-03' },
    extractor: 'stub',
  });
  assert.deepEqual(rows(after)[0], {
    period: '2025-01',
    value: 200,
    status: 'reported',
    release: 'gas-q1',
  });
  const { checkedOn, awaitingRelease } = after['site.json'] as Entity.Site;
  assert.equal(checkedOn, '2025-04-03');
  assert.deepEqual(awaitingRelease, ['combined', 'crude', 'domestic'], 'gas no longer waits');
});

test('without --write the command shows everything and changes nothing', async (t) => {
  const { run, data } = await setUp(t);
  const before = await data();
  const result = await run([q1], { write: false });
  assert.deepEqual([result.problems, result.written, result.changes.length], [[], [], 3]);
  assert.deepEqual(await data(), before);
  // Without the address it still compares, and says what is missing.
  const unnamed = await run([q1], { urls: undefined, retrieved: undefined });
  assert.deepEqual(unnamed.problems, [
    'give --url once for each new file, in this order: gas.json',
    'give the day the files were downloaded: --retrieved',
  ]);
  assert.equal(unnamed.changes.length, 3);
  assert.deepEqual(await data(), before);
});

test('a file that was loaded before is known by its content, whatever its name', async (t) => {
  const { run } = await setUp(t);
  await run([q1]);
  const again = await run([{ ...q1, name: 'copy.json' }], { urls: [], retrieved: undefined });
  assert.deepEqual([again.files[0]?.state, again.files[0]?.release?.id], ['known', 'gas-q1']);
  assert.deepEqual(
    [again.problems, again.changes, again.unchanged, again.written],
    [[], [], 3, []],
  );
  const other = await run([q1], { id: 'other' });
  assert.deepEqual(other.problems, [
    '--url is not needed, because no file is new',
    'gas.json was loaded by the extractor "stub" (gas-q1)',
  ]);
});

test('unchanged figures keep the first release, and a later file of the same name gets its own id', async (t) => {
  const { run, data } = await setUp(t);
  await run([q1]);
  const { written } = await run(
    [
      {
        covers: { from: '2025-01', to: '2025-04' },
        observations: [...q1.observations!, ...gas(['2025-04', 225, 'provisional'])],
      },
    ],
    { retrieved: '2025-05-04', today: '2025-05-04' },
  );
  assert.deepEqual(written, ['series/gas.json', 'releases/gas-q1-2.json', 'site.json']);
  assert.deepEqual(
    rows(await data()).map(({ release }) => release),
    ['gas-q1', 'gas-q1', 'gas-q1', 'gas-q1-2'],
  );
});

test('a changed figure needs a reason, and readers see the first figure', async (t) => {
  const { run, data } = await setUp(t);
  await run([q1]);
  const revised: Content = {
    observations: gas(['2025-01', 200], ['2025-02', 1212.5, 'provisional'], ['2025-03', 221.5]),
  };
  const note = new Map([['gas 2025-02', 'A plant opened.']]);
  const refused = await run([revised], { notes: note });
  assert.deepEqual(refused.problems, [
    'gas 2025-02 changes from 210 to 1212.5; give the reason with --reason',
    'gas 2025-03 changes from 220 to 221.5; give the reason with --reason',
    'series/gas.json, 2025-03: 221.5 differs by more than 40% from the figure before it (1212.5); correct it or add a note',
  ]);
  const notes = note.set('gas 2025-03', 'It closed again.');
  assert.deepEqual(
    (await run([revised], { notes, reason: 'The regulator settled it.' })).problems,
    [],
  );
  assert.deepEqual(rows(await data()).slice(1), [
    {
      period: '2025-02',
      value: 1212.5,
      status: 'provisional',
      release: 'gas-q1-2',
      note: 'A plant opened.',
      revisionNote: 'First published as 210 MMSCF. The regulator settled it.',
    },
    {
      period: '2025-03',
      value: 221.5,
      status: 'revised',
      release: 'gas-q1-2',
      note: 'It closed again.',
      revisionNote: 'First published as 220 MMSCF. The regulator settled it.',
    },
  ]);

  // The next file changes one of them again, and prints the other as final.
  const later: Content = {
    observations: gas(['2025-01', 200], ['2025-02', 1213], ['2025-03', 221.5]),
  };
  assert.deepEqual((await run([later], { reason: 'The accounts were audited.' })).problems, []);
  const [, february, march] = rows(await data());
  assert.deepEqual(
    [february?.status, february?.revisionNote, february?.note],
    ['revised', 'First published as 210 MMSCF. The accounts were audited.', 'A plant opened.'],
  );
  assert.deepEqual([march?.status, march?.release], ['revised', 'gas-q1-2']);
});

test('a month that is still to come names no release, and gets its figure without a reason', async (t) => {
  const { run, data } = await setUp(t, (files) =>
    change<Entity.Series>(files, 'series/gas.json', (series) => series.observations.splice(0)),
  );
  const march = async () => rows(await data())[2];
  const upTo = (to: string, ...last: Figure): Content => ({
    covers: { from: '2025-01', to },
    observations: gas(['2025-01', 200], ['2025-02', 210], last),
  });
  const february = upTo('2025-02', '2025-03', null, 'not_yet_published');
  assert.deepEqual((await run([february])).problems, []);
  assert.deepEqual(await march(), {
    period: '2025-03',
    value: null,
    status: 'not_yet_published',
  });
  assert.deepEqual((await run([upTo('2025-03', '2025-03', 219)])).problems, []);
  assert.deepEqual(await march(), {
    period: '2025-03',
    value: 219,
    status: 'reported',
    release: 'gas-q1-2',
  });
});

test('a month that was still to come was skipped once a later one has a figure', async (t) => {
  const { run, data } = await setUp(t, (files) =>
    change<Entity.Series>(files, 'series/gas.json', (series) => series.observations.splice(0)),
  );
  const zeros: Content = {
    name: 'january.json',
    covers: { from: '2025-01', to: '2025-01' },
    observations: gas(['2025-01', 200], ['2025-02', null, 'not_yet_published']),
  };
  assert.deepEqual((await run([zeros])).problems, []);
  assert.equal(rows(await data())[1]?.status, 'not_yet_published');

  const later: Content = {
    name: 'march.json',
    covers: { from: '2025-03', to: '2025-03' },
    observations: gas(['2025-03', 210]),
  };
  const { problems, changes, unchanged } = await run([later]);
  assert.deepEqual([problems, unchanged], [[], 0]);
  assert.deepEqual(
    changes.map(({ period, after }) => [period, after.status]),
    [
      ['2025-03', 'reported'],
      ['2025-02', 'missing'],
    ],
  );
  assert.equal(rows(await data())[1]?.status, 'missing');

  // The older file still has it as a month to come, which changes nothing.
  const again = await run([zeros], { urls: [], retrieved: undefined });
  assert.deepEqual([again.problems, again.changes, again.unchanged], [[], [], 2]);
});

test('an older file changes nothing that a newer one gave, whatever the reason', async (t) => {
  const { run, data } = await setUp(t);
  const older: Content = {
    name: 'february.json',
    covers: { from: '2025-01', to: '2025-02' },
    observations: gas(
      ['2025-01', 200],
      ['2025-02', 209, 'provisional'],
      ['2025-03', null, 'not_yet_published'],
    ),
  };
  const newer: Content = { name: 'march.json', ...q1 };
  assert.deepEqual((await run([older], { reason: 'The first figure was wrong.' })).problems, [
    'gas 2025-03 is 220 in data/ and still to come in february.json; a published figure cannot be taken back that way. If the publisher withdrew it, its status is "missing"',
    'series/gas.json, 2025-03: the figure names no release',
  ]);
  await run([newer]);
  const before = await data();

  // The figure of January is the same, so there is nothing to say about it.
  const again = await run([older], { reason: 'The regulator settled it.' });
  assert.deepEqual(again.older, [
    {
      name: 'february.json',
      newer: ['gas-q1'],
      figures: ['gas 2025-02', 'gas 2025-03'],
      tables: [],
    },
  ]);
  assert.deepEqual(again.changes, []);
  assert.deepEqual(again.problems, ['--reason is not needed, because no published figure changes']);
  assert.deepEqual((await run([older])).problems, []);
  assert.deepEqual(await data(), before);
  assert.match(
    describeIngest(again),
    /february\.json is older than gas-q1, and does not replace what is from there: 2 figures \(gas 2025-02, gas 2025-03\)\n/,
  );

  // It still fills the months that data/ does not have.
  const history: Content = {
    covers: { from: '2024-12', to: '2025-02' },
    observations: gas(['2024-12', 190], ['2025-02', 209]),
  };
  assert.deepEqual((await run([history])).problems, []);
  assert.deepEqual(
    rows(await data()).map(({ period, value, release }) => [period, value, release]),
    [
      ['2024-12', 190, 'gas-q1-2'],
      ['2025-01', 200, 'gas-q1'],
      ['2025-02', 210, 'gas-q1'],
      ['2025-03', 220, 'gas-q1'],
    ],
  );
});

test('a file that was loaded before does not undo the one after it', async (t) => {
  const { run, data } = await setUp(t);
  const corrected: Content = {
    observations: gas(['2025-01', 200], ['2025-02', 210], ['2025-03', 221]),
  };
  await run([q1]);
  await run([corrected], { reason: 'The regulator settled it.' });
  const before = await data();
  const { problems, older } = await run([q1], { urls: [] });
  assert.deepEqual(
    [problems, older[0]?.newer, older[0]?.figures],
    [[], ['gas-q1-2'], ['gas 2025-03']],
  );
  assert.deepEqual(await data(), before);
  // A note can still be added to a figure that stays.
  const notes = new Map([['gas 2025-03', 'A plant opened.']]);
  await run([q1], { urls: [], notes });
  assert.deepEqual(rows(await data())[2], {
    ...rows(before)[2],
    note: 'A plant opened.',
  });
});

test('the day the publisher printed tells which file is newer, before the months do', async (t) => {
  const { run, data } = await setUp(t);
  await run([{ ...q1, publisherDate: '2025-04-01' }]);
  const audited: Content = {
    covers: { from: '2025-01', to: '2025-02' },
    publisherDate: '2025-04-03',
    observations: gas(['2025-01', 200], ['2025-02', 211]),
  };
  assert.deepEqual((await run([audited], { reason: 'The accounts were audited.' })).problems, []);
  assert.deepEqual(
    rows(await data()).map(({ value }) => value),
    [200, 211, 220],
  );
});

test('two files with the same months are one problem, and one after the other they load', async (t) => {
  const { run, data } = await setUp(t);
  const april: Content = {
    name: 'april.json',
    covers: { from: '2025-01', to: '2025-04' },
    observations: [...q1.observations!, ...gas(['2025-04', 225])],
  };
  const march: Content = { name: 'march.json', ...q1 };
  const later = { retrieved: '2025-05-04', today: '2025-05-04' };
  const both = await run([march, april], later);
  assert.deepEqual(both.problems, [
    'march.json and april.json both give January 2025 to March 2025; load the older file first, and then the newer one',
  ]);
  assert.deepEqual((await run([march])).problems, []);
  assert.deepEqual((await run([april], later)).problems, []);
  assert.equal(rows(await data()).length, 4);
});

test('a reason is a few words, and goes with a change', async (t) => {
  const { run } = await setUp(t);
  const short = '--reason should say in a few words why the figures change, because readers see it';
  assert.deepEqual((await run([q1], { reason: '.' })).problems, [short]);
  assert.deepEqual((await run([q1], { reason: 'It was settled.' })).problems, [
    '--reason is not needed, because no published figure changes',
  ]);
});

test('a figure that the file no longer has is reported and stays', async (t) => {
  const { run, data } = await setUp(t);
  await run([q1]);
  const { vanished, problems } = await run([
    { observations: gas(['2025-01', 200], ['2025-03', 221]) },
  ]);
  assert.deepEqual(vanished, [{ series: 'gas', period: '2025-02', value: 210 }]);
  assert.equal(problems.length, 1); // The reason for March.
  assert.equal(rows(await data()).length, 3);
});

const refusals: [
  name: string,
  contents: Content[],
  problem: string | RegExp,
  options?: Partial<IngestOptions>,
][] = [
  [
    'nothing was compared',
    [q1],
    'the extractor compared nothing, so nothing confirms the figures',
    {
      extractor: { ...stub, read: async (files) => ({ ...(await stub.read(files)), checks: [] }) },
    },
  ],
  [
    'a check fails',
    [q1],
    'a check failed: Same',
    {
      extractor: {
        ...stub,
        read: async (files) => ({
          ...(await stub.read(files)),
          checks: [{ ...passed, ok: false }],
        }),
      },
    },
  ],
  [
    'a series does not exist',
    [{ observations: [{ ...q1.observations![0]!, series: 'coal' }] }],
    'there is no data/series/coal.json; write it by hand, without observations',
  ],
  [
    'two files give the same month',
    [q1, { ...q1, name: 'b.json', covers: { from: '2024-01', to: '2025-03' } }],
    'gas.json and b.json both give January 2025 to March 2025; load the older file first, and then the newer one',
  ],
  [
    'the files were downloaded in the future',
    [q1],
    '--retrieved: 2025-04-05 is still to come',
    { retrieved: '2025-04-05' },
  ],
  [
    'the day is not a day',
    [q1],
    '--retrieved: "3 April" is not a date (YYYY-MM-DD)',
    { retrieved: '3 April' },
  ],
  [
    'one file gives a month twice',
    [{ observations: [...q1.observations!, ...gas(['2025-01', 200])] }],
    'gas 2025-01 is listed twice',
  ],
  [
    'the files were downloaded before the months they cover',
    [q1],
    'releases/gas-q1.json, retrievedOn: 2019-01-01 is before the last month the file covers (2025-03)',
    { retrieved: '2019-01-01' },
  ],
  [
    'the address is not safe',
    [q1],
    'releases/gas-q1.json, fileUrl: is not an https address',
    { urls: ['http://publisher.example/'] },
  ],
  [
    'a note is for another month',
    [q1],
    '--note names gas 2024-01, which is not in the files',
    { notes: new Map([['gas 2024-01', 'Odd.']]) },
  ],
  [
    'a month is outside the release',
    [{ ...q1, covers: { from: '2025-01', to: '2025-02' } }],
    'series/gas.json, 2025-03: the release "gas-q1" does not cover this month',
  ],
  [
    'a figure contradicts another series',
    [{ observations: gas(['2025-01', 49], ['2025-02', 210], ['2025-03', 220]) }],
    /domestic\.json, 2025-01: 50 is larger than gas/,
    { reason: 'The publisher corrected it.' },
  ],
];
for (const [name, contents, problem, options] of refusals)
  test(`nothing is written when ${name}`, async (t) => {
    const { run, data } = await setUp(t);
    const before = await data();
    const { problems, written } = await run(contents, options);
    assert.ok(
      problems.some((item) =>
        typeof problem === 'string' ? item === problem : problem.test(item),
      ),
      problems.join('\n'),
    );
    assert.deepEqual(written, []);
    assert.deepEqual(await data(), before);
  });

test('the same file given twice is refused', async (t) => {
  const { run } = await setUp(t);
  await assert.rejects(
    run([q1, { ...q1, name: 'b.json' }]),
    /^InputError: b\.json and gas\.json are/,
  );
});

const buyers = {
  id: 'gas-buyers',
  title: 'Buyers of gas by type',
  shortTitle: 'Gas buyers',
  group: 'Test group',
  aliases: [],
  source: 'gas',
  description: 'How many buyers there are of each type.',
  notes: ['Counted by hand.'],
  columns: [
    { id: 'type', label: 'Type', type: 'text' },
    { id: 'number', label: 'Buyers', type: 'number' },
  ],
  rows: [],
};
const snapshot = (asOf: string, ...cells: ExtractedTable['rows']): Content => ({
  covers: { from: '2025-01', to: '2025-04' },
  tables: [{ table: 'gas-buyers', asOf, rows: cells }],
});

test('a table is filled, replaced by a new snapshot, and corrected only with a reason', async (t) => {
  const { run, data } = await setUp(t, (files) => (files['tables/gas-buyers.json'] = buyers));
  const table = async () => (await data())['tables/gas-buyers.json'] as Entity.Table;
  const first = await run([snapshot('2025-03-01', ['Power', 4], ['Industry', 9])]);
  assert.deepEqual([first.problems, first.tables[0]?.rows], [[], []]);
  assert.deepEqual(await table(), {
    ...buyers,
    release: 'gas-q1',
    asOf: '2025-03-01',
    rows: [
      ['Power', 4],
      ['Industry', 9],
    ],
    checkedOn: '2025-04-03',
  });

  const second = await run([snapshot('2025-04-01', ['Power', 5], ['Homes', null])]);
  assert.deepEqual(second.problems, []);
  assert.deepEqual(second.tables, [
    {
      table: 'gas-buyers',
      release: 'gas-q1-2',
      snapshot: 'as of 2025-04-01',
      before: 'as of 2025-03-01',
      rows: ['Power: 4 -> 5', 'Homes: new, no figure', 'Industry: gone, was 9'],
      size: 2,
    },
  ]);

  const corrected = [snapshot('2025-04-01', ['Power', 6], ['Homes', null])];
  assert.deepEqual((await run(corrected)).problems, [
    'the table gas-buyers changes for the same period; give the reason with --reason',
  ]);
  assert.deepEqual((await run(corrected, { reason: 'One was left out.' })).problems, []);
  assert.deepEqual((await table()).notes, [
    'Counted by hand.',
    'Corrected on 4 April 2025. One was left out.',
  ]);
  assert.deepEqual((await run(corrected, { urls: [] })).tables, []);

  // The table of March does not come back, although the file covers the same months.
  const older = await run([snapshot('2025-03-01', ['Power', 4], ['Industry', 9])], { urls: [] });
  assert.deepEqual([older.problems, older.tables, older.written], [[], [], []]);
  assert.deepEqual(older.older[0]?.tables, ['gas-buyers']);
  assert.equal((await table()).asOf, '2025-04-01');
  const both = await run([
    snapshot('2025-04-01', ['Power', 6]),
    { ...snapshot('2025-04-01', ['Power', 7]), name: 'b.json' },
  ]);
  assert.ok(both.problems.includes('gas.json and b.json both give the table gas-buyers'));
});

test('the next file of a table with one file for each month needs one address', async (t) => {
  const { run, data } = await setUp(t, (files) => (files['tables/gas-buyers.json'] = buyers));
  /** One file for each month. The last one gives the table, with the rows of all. */
  const byMonth: Extractor = {
    title: 'Stub',
    read: (files) => ({
      checks: [passed],
      documents: files.map((file, index) => {
        const month = (JSON.parse(file.bytes.toString()) as Content).covers?.to ?? '';
        const release = { source: 'gas', title: month, covers: { from: month, to: month } };
        const rows = files.map((_, at): [string, number] => [`2025-0${at + 1}`, at]);
        const covers = { from: '2025-01', to: month };
        return {
          file,
          release: { id: `gas-${month}`, ...release },
          ...(index === files.length - 1 && {
            tables: [{ table: 'gas-buyers', covers, rowFiles: files, rows }],
          }),
        };
      }),
    }),
  };
  const contents = ['2025-01', '2025-02', '2025-03'].map((month) => ({
    name: `${month}.json`,
    covers: { from: month, to: month },
  }));
  const load = (count: number, urls: string[]) =>
    run(contents.slice(0, count), { extractor: byMonth, urls });

  const [a, b] = ['https://publisher.example/a', 'https://publisher.example/b'] as const;
  const [problem] = (await load(2, [b])).problems;
  assert.ok(problem?.endsWith('in this order: 2025-01.json, 2025-02.json'), problem);
  const first = await load(2, [a, b]);
  assert.deepEqual(first.problems, []);
  assert.deepEqual(
    first.files.map(({ state, release }) => [state, release?.id, release?.fileUrl]),
    [
      ['new', 'gas-2025-01', a],
      ['new', 'gas-2025-02', b],
    ],
  );
  const table = async () => (await data())['tables/gas-buyers.json'] as Entity.Table;
  assert.ok(Object.hasOwn(await data(), 'releases/gas-2025-01.json'));
  assert.deepEqual(
    [(await table()).release, (await table()).rowReleases],
    ['gas-2025-02', ['gas-2025-01', 'gas-2025-02']],
  );
  assert.deepEqual((await load(2, [])).tables, [], 'the same files change nothing');

  // The next month needs the address of the new file only.
  assert.deepEqual((await load(3, ['https://publisher.example/c'])).problems, []);
  assert.deepEqual(
    [(await table()).release, (await table()).rowReleases],
    ['gas-2025-03', ['gas-2025-01', 'gas-2025-02', 'gas-2025-03']],
  );
});

test('a table can have rows from several files, and each file gets its release', async (t) => {
  const { run, data } = await setUp(t, (files) => (files['tables/gas-buyers.json'] = buyers));
  const covers = { from: '2025-01', to: '2025-03' };
  const extractor = (...names: string[]): Extractor => ({
    title: 'Two files',
    read: (files) => {
      const rowFiles = names.map((name) => files.find((file) => file.name === name)!);
      const [first, last] = files;
      const release = { source: 'gas', title: 'Gas report', covers };
      const rows: ExtractedTable['rows'] = [
        ['Power', 4],
        ['Industry', 9],
      ];
      return {
        checks: [passed],
        documents: [
          { file: first!, release: { ...release, id: 'gas-a' } },
          {
            file: last!,
            release: { ...release, id: 'gas-b' },
            tables: [{ table: 'gas-buyers', covers, rows, rowFiles }],
          },
        ],
      };
    },
  });
  const files = [{ name: 'a.json', covers }, { name: 'b.json' }];
  const wrong = await run(files, { extractor: extractor('b.json', 'b.json'), write: false });
  assert.deepEqual(
    wrong.files.map(({ state }) => state),
    ['checked', 'new'],
  );
  const result = await run(files, { extractor: extractor('a.json', 'b.json') });
  assert.deepEqual(result.problems, []);
  assert.ok(result.written.includes('releases/gas-a.json'));
  assert.ok(result.written.includes('releases/gas-b.json'));
  const table = (await data())['tables/gas-buyers.json'] as Entity.Table;
  assert.deepEqual([table.release, table.rowReleases], ['gas-b', ['gas-a', 'gas-b']]);

  // The same rows again change nothing. From other files, they get the new releases.
  const again = { extractor: extractor('a.json', 'b.json'), urls: [] };
  assert.deepEqual((await run(files, again)).tables, []);
  const swapped = await run(files, { extractor: extractor('b.json', 'a.json'), urls: [] });
  assert.deepEqual(swapped.problems, []);
  assert.deepEqual(swapped.tables[0]?.rowReleases, ['gas-b', 'gas-a']);
});

test('a table without a file is refused', async (t) => {
  const { run } = await setUp(t);
  const { problems } = await run([snapshot('2025-03-01', ['Power', 4])]);
  assert.deepEqual(problems, [
    'there is no data/tables/gas-buyers.json; write it by hand, with "rows": []',
  ]);
});

test('the report shows files, checks, each kind of change and what to do', async (t) => {
  const { run, folder } = await setUp(t);
  await run([q1]);
  const result = await run(
    [
      {
        name: 'april.json',
        covers: { from: '2025-01', to: '2025-04' },
        observations: gas(['2025-01', 200], ['2025-03', 221], ['2025-04', 1400, 'provisional']),
      },
    ],
    { today: '2025-05-05', retrieved: '2025-05-05' },
  );
  assert.equal(
    describeIngest(result).replace(/ [0-9a-f]{12} /, ' <checksum> '),
    `Stub

Files
  april.json  <checksum>  new, becomes gas-q1-2 (2025-01 to 2025-04)

Checks
  ok      Same: 1 compared, at most 0 MMSCF apart, 0 allowed

Figures
  gas
    2025-03  revised  220 -> 221 (reported -> revised)  +5.2% on the figure before
             Revision: First published as 220 MMSCF.
    2025-04  new      1,400 (provisional)  +533.5% on the figure before
             needs a note, because the step is large
  gas 2025-02: 210 is in data/ and no longer in the file. It stays; look into it.
  1 month already there

Problems
  - gas 2025-03 changes from 220 to 221; give the reason with --reason
  - series/gas.json, 2025-04: 1400 differs by more than 40% from the figure before it (221); correct it or add a note

Nothing was written, because of 2 problems.`,
  );
  assert.ok((await readdir(folder)).includes('releases'));
  assert.ok((await readFile(join(folder, 'series/gas.json'), 'utf8')).includes('220'));
});

test('a long first load is summed up, and large steps are still shown', async (t) => {
  const { run } = await setUp(t);
  const months = Array.from({ length: 24 }, (_, index): Figure => [
    `${2023 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`,
    index === 5 ? 300 : 200,
  ]);
  const result = await run([
    {
      covers: { from: '2023-01', to: '2025-03' },
      observations: [...gas(...months), ...q1.observations!],
    },
  ]);
  const text = describeIngest(result);
  assert.match(text, /\n {4}24 new months, 2023-01 to 2024-12, from 200 to 200\n/);
  assert.match(text, /\n {4}2023-06 {2}new {6}300 \(reported\) {2}\+50\.0% on the figure before\n/);
  assert.match(text, /\n {4}3 months unchanged, now with the release\n/);
  assert.equal(text.match(/ new {6}/g)?.length, 1);
});

test('the command explains itself when it is called wrongly', async () => {
  const call = (...args: string[]) =>
    new Promise<[code: unknown, output: string]>((resolve) =>
      execFile(process.execPath, [join(root, 'scripts/ingest.ts'), ...args], (error, _, output) =>
        resolve([error?.code, output]),
      ),
    );
  for (const [args, message] of [
    [[], 'Name an extractor and at least one file.'],
    [['no-such-extractor', 'a.pdf'], 'There is no extractor "no-such-extractor".'],
    [['a', 'b', '--note', 'gas: high'], '--note "gas: high" is not "<series> <month>: <text>"'],
    [['a', 'b', '--force'], "Unknown option '--force'"],
    [['a', 'b.pdf', 'https://publisher.example/b.pdf'], 'Write -- before the extractor'],
  ] as const) {
    const [code, output] = await call(...args);
    assert.equal(code, 2, message);
    assert.ok(output.startsWith(message), output);
    assert.match(output, /Usage: npm run ingest -- <extractor> <file>/);
  }
});
