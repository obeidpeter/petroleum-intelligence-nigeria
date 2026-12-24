import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { InputError, mediaTypeOf, readInputFile } from '../../../scripts/lib/input-files.ts';
import { makePdf } from '../../fixtures/pdf.ts';
import { makeWorkbook } from '../../fixtures/workbook.ts';

const pdf = makePdf([[{ text: 'JANUARY', x: 40, y: 40 }]]);
const page = '\uFEFF<!-- saved -->\n<!DOCTYPE html><html><title>Access denied</title></html>';

test('a file that no extractor can use is refused, with what to do', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'input-'));
  t.after(() => rm(folder, { recursive: true }));
  const at = (name: string) => join(folder, name);
  await mkdir(at('folder.pdf'));
  await writeFile(at('large.pdf'), pdf);
  await truncate(at('large.pdf'), 130 * 1024 * 1024);
  const refused: [name: string, content: string | Buffer | undefined, message: string][] = [
    ['absent.pdf', undefined, 'does not exist'],
    ['folder.pdf', undefined, 'is a folder, not a file'],
    ['empty.pdf', '', 'is empty; download it again'],
    ['page.pdf', page, 'is a web page, not the document; download it again in a browser'],
    ['cut.pdf', pdf.subarray(0, pdf.length - 20), 'is cut off; download it again'],
    [
      'large.pdf',
      undefined,
      'has 130 MB, and files above 100 MB are not read; check that it is the right one',
    ],
  ];
  for (const [name, content, message] of refused) {
    if (content !== undefined) await writeFile(at(name), content);
    await assert.rejects(readInputFile(at(name)), (error) => {
      assert.ok(error instanceof InputError);
      assert.equal(error.message, `${at(name)} ${message}`);
      return true;
    });
  }
});

test('whole files of every kind are read, a saved web page too', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'input-'));
  t.after(() => rm(folder, { recursive: true }));
  const files: [name: string, content: string | Buffer, type: string][] = [
    ['a.pdf', pdf, 'application/pdf'],
    // Publishers give files the wrong name.
    [
      'b.pdf',
      makeWorkbook([{ name: 'a', rows: [[1]] }]),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    ['c.json', '[{ "month": "2026-01" }]', 'application/json'],
    ['d.csv', 'month,value\n2026-01,5\n', 'text/csv'],
    ['quoted.csv', 'name,value\n"Oil, crude",5\nGas,6', 'text/csv'],
    ['d.txt', 'First, a sentence.\nThen one without.\n', 'text/plain'],
    ['e.html', page, 'text/html'],
  ];
  for (const [name, content, type] of files) {
    await writeFile(join(folder, name), content);
    const file = await readInputFile(join(folder, name));
    assert.deepEqual([file.name, file.sha256.length, mediaTypeOf(file.bytes)], [name, 64, type]);
  }
});
