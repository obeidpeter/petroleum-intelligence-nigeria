import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { describeImport, importObservations, replaceFiles } from '../../../scripts/lib/import.ts';
import { loadData } from '../../../src/data/load.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { makeFiles, writeDataFiles } from '../../fixtures/data.ts';

async function makeFolder(t: TestContext): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'import-'));
  t.after(() => rm(folder, { recursive: true }));
  await writeDataFiles(folder, makeFiles());
  return folder;
}

/** Every file with its content, so that a leftover or a change shows up. */
async function snapshot(folder: string): Promise<Record<string, string>> {
  const files = (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  return Object.fromEntries(
    await Promise.all(files.map(async (file) => [file, await readFile(file, 'utf8')] as const)),
  );
}

const rowsOf = async (folder: string, id: string) =>
  (await loadData(folder)).series.find((series) => series.id === id)?.observations;

const figure = (series: string, period: string, value: number, extra = {}) => ({
  series,
  period,
  value,
  status: 'provisional',
  ...extra,
});

test('new figures are added in order and only the files concerned are written', async (t) => {
  const folder = await makeFolder(t);
  const before = await snapshot(folder);
  const result = await importObservations(folder, {
    checkedOn: '2025-05-12',
    observations: [
      figure('combined', '2025-04', 1200),
      figure('combined', '2025-03', 1150),
      { series: 'gas', period: '2025-01', value: 200, status: 'reported' },
    ],
  });
  assert.deepEqual(result.written, ['series/combined.json', 'site.json']);
  assert.equal(result.unchanged, 1);
  assert.deepEqual(
    (await rowsOf(folder, 'combined'))?.map((row) => [row.period, row.value, row.status]),
    [
      ['2025-01', 1000, 'reported'],
      ['2025-02', 1100, 'reported'],
      ['2025-03', 1150, 'provisional'],
      ['2025-04', 1200, 'provisional'],
    ],
  );
  assert.equal((await loadData(folder)).site.checkedOn, '2025-05-12');
  const after = await snapshot(folder);
  assert.deepEqual(Object.keys(after), Object.keys(before));
  assert.equal(after[join(folder, 'series/gas.json')], before[join(folder, 'series/gas.json')]);
  assert.equal(
    describeImport(result),
    [
      'combined 2025-04: not listed -> 1200 (provisional)',
      'combined 2025-03: no figure (missing) -> 1150 (provisional)',
      'checked on: 2025-04-02 -> 2025-05-12',
      '',
      '2 changed, 1 already there.',
      'Wrote series/combined.json, site.json.',
    ].join('\n'),
  );
});

test('a series stops waiting for its release once every figure names one', async (t) => {
  const folder = await makeFolder(t);
  await writeDataFiles(folder, {
    'releases/scan.json': {
      id: 'scan',
      source: 'gas',
      title: 'Scanned gas report',
      fileUrl: 'https://publisher.example/scan.pdf',
      sha256: 'a'.repeat(64),
      bytes: 1,
      mediaType: 'application/pdf',
      retrievedOn: '2025-04-02',
      covers: { from: '2025-01', to: '2025-03' },
      extractor: 'by-hand',
    } satisfies Entity.Release,
  });
  const waiting = async () => (await loadData(folder)).site.awaitingRelease;
  const load = (...figures: [period: string, value: number][]) =>
    importObservations(folder, {
      checkedOn: '2025-04-02',
      observations: figures.map(([period, value]) =>
        figure('gas', period, value, { release: 'scan' }),
      ),
    });
  await assert.rejects(load(['2025-01', 200]), /gas\.json, 2025-02: the figure names no release/);
  assert.deepEqual(await waiting(), ['combined', 'crude', 'domestic', 'gas']);
  await load(['2025-01', 200], ['2025-02', 210], ['2025-03', 220]);
  assert.deepEqual(await waiting(), ['combined', 'crude', 'domestic']);
});

test('a revision replaces the figure and keeps the reason', async (t) => {
  const folder = await makeFolder(t);
  const revision = { status: 'revised', revisionNote: 'Table reissued.' };
  const result = await importObservations(folder, {
    checkedOn: '2025-04-02',
    observations: [figure('gas', '2025-02', 215, revision)],
  });
  assert.match(
    describeImport(result),
    /^gas 2025-02: 210 \(reported\) -> 215 \(revised\) {2}Reason: Table reissued\.$/m,
  );
  assert.deepEqual((await rowsOf(folder, 'gas'))?.[1], {
    period: '2025-02',
    value: 215,
    ...revision,
  });
  // The same figure again with a later status keeps the reason.
  await importObservations(folder, {
    checkedOn: '2025-04-03',
    observations: [figure('gas', '2025-02', 215, { status: 'reported' })],
  });
  assert.equal((await rowsOf(folder, 'gas'))?.[1]?.revisionNote, 'Table reissued.');
});

const rejections: [name: string, input: unknown, message: RegExp][] = [
  [
    'a changed figure without a reason',
    { checkedOn: '2025-04-02', observations: [figure('gas', '2025-02', 215)] },
    /observations\[0\]\.revisionNote: gas 2025-02 changes from 210 to 215; give the reason/,
  ],
  [
    'a figure that contradicts the other data',
    {
      checkedOn: '2025-05-12',
      observations: [figure('crude', '2025-03', 960), figure('combined', '2025-03', 950)],
    },
    /series\/crude\.json, 2025-03: 960 is larger than combined \(950\)/,
  ],
  [
    'an earlier date, an unknown series and a repeated month, all at once',
    {
      checkedOn: '2025-01-01',
      observations: [
        figure('rigs', '2025-03', 10),
        figure('gas', '2025-03', 220, { status: 'reported' }),
        figure('gas', '2025-03', 220, { status: 'reported' }),
      ],
    },
    /checkedOn: is before the last check on 2025-04-02[^]*unknown series "rigs"[^]*gas 2025-03 is listed twice/,
  ],
  [
    'a file of the wrong form',
    { checkedOn: '12 May 2025', observations: [figure('gas', '2025-13', -1, { metric: 'gas' })] },
    /checkedOn: is not a date[^]*period: is not a month[^]*Unrecognized key: "metric"/,
  ],
  [
    'a check in the future',
    { checkedOn: '2999-12-23', observations: [figure('gas', '2025-03', 220)] },
    /site\.json, checkedOn: 2999-12-23 is in the future/,
  ],
  [
    'a figure that leaves out a month',
    { checkedOn: '2025-06-12', observations: [figure('gas', '2025-05', 220)] },
    /series\/gas\.json, 2025-04: the month is not listed; add it with the value null/,
  ],
  [
    'an empty file',
    { checkedOn: '2025-05-12', observations: [] },
    /observations: holds no figures/,
  ],
];

for (const [name, input, message] of rejections)
  test(`the import refuses ${name} and changes nothing`, async (t) => {
    const folder = await makeFolder(t);
    const before = await snapshot(folder);
    await assert.rejects(importObservations(folder, input), { name: 'DataError', message });
    assert.deepEqual(await snapshot(folder), before);
  });

test('a failure while writing puts the first files back and leaves no temporary file', async (t) => {
  const folder = await makeFolder(t);
  await mkdir(join(folder, 'taken.json')); // A folder cannot be replaced by a file.
  await writeFile(join(folder, 'taken.json/inside'), '');
  const before = await snapshot(folder);
  await assert.rejects(
    replaceFiles(
      folder,
      new Map([
        ['site.json', 'new'],
        ['taken.json', 'new'],
      ]),
    ),
  );
  assert.deepEqual(await snapshot(folder), before);
});

/** Runs the command, which works on data/ itself, with files that must stop it. */
const runCommand = (path: string) =>
  new Promise<{ code: unknown; output: string }>((resolve) =>
    execFile(process.execPath, [join(root, 'scripts/import.ts'), path], (error, stdout, stderr) =>
      resolve({ code: error?.code ?? 0, output: stdout + stderr }),
    ),
  );

test('the command explains a file that it cannot read', async (t) => {
  const folder = await makeFolder(t);
  const absent = join(folder, 'nope.json');
  assert.deepEqual(await runCommand(absent), {
    code: 1,
    output: `Cannot read ${absent}: there is no such file\n\nNothing was imported.\n`,
  });
  assert.deepEqual(await runCommand(folder), {
    code: 1,
    output: `Cannot read ${folder} (EISDIR)\n\nNothing was imported.\n`,
  });
  const repeated = join(folder, 'repeated.json');
  await writeFile(repeated, '{"checkedOn":"2025-04-02","checkedOn":"2025-04-03"}');
  assert.deepEqual(await runCommand(repeated), {
    code: 1,
    output: 'the field "checkedOn" is given twice\n\nNothing was imported.\n',
  });
});
