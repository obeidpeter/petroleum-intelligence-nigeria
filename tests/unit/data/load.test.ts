import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadData, parseJson } from '../../../src/data/load.ts';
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

test('a field that is given twice is refused, also deep in a file', () => {
  for (const text of [
    '{"unit":"kb/d","name":"Oil","unit":"MMSCF"}',
    '[{"a":{}},{"b":[{"unit":1,"x":{"unit":2},"unit" : 3}]}]',
    '{"unit":1,"\\u0075nit":2}',
  ])
    assert.throws(() => parseJson(text), {
      name: 'SyntaxError',
      message: 'the field "unit" is given twice',
    });
  for (const value of [
    [{ a: 1 }, { a: 1 }],
    { a: { a: { a: 'a' } }, b: ['a', 'a', '{"b":1,"b":2}', '\\"', '}{'] },
  ])
    assert.deepEqual(parseJson(JSON.stringify(value, null, 1)), value);
});

test('a file with a repeated field is named', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'data-'));
  t.after(() => rm(folder, { recursive: true }));
  await writeDataFiles(folder, makeFiles());
  await writeFile(join(folder, 'layers.json'), '[{"id":"a","id":"b"}]');
  await assert.rejects(loadData(folder), {
    message: /layers\.json: is not valid JSON: the field "id" is given twice/,
  });
});

test('a folder that does not exist is an error', () =>
  assert.rejects(loadData(join(tmpdir(), 'no-such-data')), { code: 'ENOENT' }));
