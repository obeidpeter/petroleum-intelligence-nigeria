import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadData } from '../../../src/data/load.ts';
import { makeFiles, writeDataFiles } from '../../fixtures/data.ts';

test('a folder is read, and files that are not JSON are all named', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'data-'));
  t.after(() => rm(folder, { recursive: true }));
  await writeDataFiles(folder, makeFiles());
  await writeFile(join(folder, 'series/.crude.json.tmp'), 'skipped');
  assert.equal((await loadData(folder)).series.length, 4);

  await writeFile(join(folder, 'site.json'), '{');
  await writeFile(join(folder, 'assets/alpha.json'), '');
  await assert.rejects(loadData(folder), {
    name: 'DataError',
    message: /assets\/alpha\.json: is not valid JSON[^]*site\.json: is not valid JSON/,
  });
});

test('a folder that does not exist is an error', () =>
  assert.rejects(loadData(join(tmpdir(), 'no-such-data')), { code: 'ENOENT' }));
