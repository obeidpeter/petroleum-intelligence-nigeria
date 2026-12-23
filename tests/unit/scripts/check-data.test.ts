import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { checkFolders, type Folder } from '../../../scripts/lib/check-data.ts';
import type { DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { makeFiles, writeDataFiles } from '../../fixtures/data.ts';

let folder = '';
let data: Folder;
before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'check-data-'));
  data = await write('data', makeFiles());
});
after(() => rm(folder, { recursive: true }));

async function write(name: string, files: DataFiles): Promise<Folder> {
  const path = join(folder, name);
  await mkdir(path);
  await writeDataFiles(path, files);
  return { name, path };
}

const files = makeFiles();
const spare = {
  ...(files['sources/registry.json'] as Entity.Source),
  id: 'spare',
  url: 'https://publisher.example/spare',
};
const asset = (edit: Partial<Entity.Asset>) => ({
  ...(files['assets/alpha.json'] as Entity.Asset),
  ...edit,
});

test('a draft is checked together with the data, and may hold sources without a use', async () => {
  const draft = await write('draft', {
    'sources/spare.json': spare,
    'assets/beta.json': asset({ id: 'beta', name: 'Beta', aliases: [], related: ['alpha'] }),
  });
  const found = await checkFolders(data, [draft]);
  assert.deepEqual(found.problems, []);
  assert.deepEqual(found.warnings, [
    { file: 'draft/sources/spare.json', field: '', message: 'no record cites this source' },
  ]);
  assert.equal(found.data?.assets.length, 2);
  assert.equal((await checkFolders(data, [])).data?.assets.length, 1);
});

test('in the data itself a source without a use is a problem', async () => {
  const unused = await write('unused', { ...makeFiles(), 'sources/spare.json': spare });
  const { problems, warnings } = await checkFolders(unused, []);
  assert.deepEqual(
    problems.map(({ file }) => file),
    ['unused/sources/spare.json'],
  );
  assert.deepEqual(warnings, []);
});

test('a problem names the folder of its file', async () => {
  const states = makeFiles()['states.json'] as Entity.State[];
  (states[0] as Entity.State).boundaryName = 'River';
  const draft = await write('faulty', {
    'states.json': states,
    'assets/beta.json': asset({ id: 'beta', name: 'Alpha terminal', aliases: [] }),
  });
  await writeFile(join(draft.path, 'assets/gamma.json'), '{');
  const { problems, replaced, data: valid } = await checkFolders(data, [draft]);
  assert.equal(valid, undefined);
  assert.deepEqual(replaced, ['data/states.json']);
  assert.deepEqual(
    problems.map(({ file }) => file),
    [
      'faulty/assets/gamma.json',
      'faulty/assets/beta.json',
      'data/assets/alpha.json',
      'faulty/states.json',
      'data/geo/states.geojson',
    ],
  );
});

test('two drafts may share a file only when it is the same', async () => {
  const one = await write('one', { 'sources/spare.json': spare });
  const same = await write('same', { 'sources/spare.json': spare });
  const other = await write('other', { 'sources/spare.json': { ...spare, gaps: 'Others.' } });
  assert.deepEqual((await checkFolders(data, [one, same])).problems, []);
  assert.deepEqual((await checkFolders(data, [one, other])).problems, [
    {
      file: 'other/sources/spare.json',
      field: '',
      message: 'differs from the same file in one; keep one of them',
    },
  ]);
});

/** Runs the command from the made-up folder, as npm would. */
const validate = (...args: string[]) =>
  new Promise<{ code: unknown; output: string }>((resolve) =>
    execFile(
      process.execPath,
      [join(root, 'scripts/validate.ts'), ...args],
      { env: { ...process.env, INIT_CWD: folder } },
      (error, stdout, stderr) => resolve({ code: error?.code ?? 0, output: stdout + stderr }),
    ),
  );

test('the command shows the problems of the chosen files only', async () => {
  const draft = asset({ id: 'beta', name: 'Beta', aliases: [], layer: 'nope', states: ['nope'] });
  await write('batch', { 'assets/beta.json': draft });
  const all = await validate('--with', 'batch');
  assert.equal(all.code, 1);
  assert.match(all.output, /batch\/assets\/beta\.json, layer: unknown layer "nope"/);
  const own = await validate('--with', 'batch/', '--only', 'BETA');
  assert.equal(own.code, 1);
  assert.match(own.output, /batch\/assets\/beta\.json, states\[0\]: unknown state "nope"/);
  const others = await validate('--with', 'batch', '--only', 'gamma');
  assert.equal(others.code, 0);
  assert.doesNotMatch(others.output, /beta\.json/);
  assert.match(others.output, /No problems in "gamma"\.[^]*Other files have \d+ problems/);
});

test('the command explains how it is used', async () => {
  for (const args of [['--nope'], ['--with', 'no-such-folder'], ['stray']]) {
    const { code, output } = await validate(...args);
    assert.equal(code, 2, output);
    assert.match(output, /Usage: npm run validate/);
  }
});
