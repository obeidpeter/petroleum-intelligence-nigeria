import assert from 'node:assert/strict';
import test from 'node:test';
import { columnsOf, readPdf, rowsOf, toGrid, type PdfText } from '../../../scripts/lib/pdf.ts';
import { makePdf, printTable } from '../../fixtures/pdf.ts';

const table = printTable(
  [
    ['Month', 'Oil (kb/d)', 'Gas'],
    ['JANUARY', '1,234.50', '-'],
    ['FEBRUARY', '', '(0.00)'],
  ],
  { x: [40, 140, 240], y: 60, size: 8 },
);

test('text comes with its page, place, size, angle and font', async () => {
  const pages = await readPdf(
    makePdf([
      [],
      [{ text: 'DRAFT', x: 200, y: 300, size: 90, angle: 45, font: 'Courier' }, ...table],
    ]),
  );
  assert.deepEqual(
    pages.map(({ number, width, height, texts }) => [number, width, height, texts.length]),
    [
      [1, 842, 595, 0],
      [2, 842, 595, 9],
    ],
  );
  const [watermark, first] = pages[1]?.texts as [PdfText, PdfText];
  assert.equal(watermark.text, 'DRAFT');
  assert.deepEqual([watermark.size, watermark.angle, watermark.font], [90, 45, 'Courier']);
  assert.deepEqual(
    [first.text, first.x, first.y, first.size, first.angle, first.font],
    ['Month', 40, 60, 8, 0, 'Helvetica'],
  );
  assert.ok(first.width > 20 && first.width < 25, `${first.width}`);
});

test('a table is put back into rows and columns once the watermark is out', async () => {
  const [page] = await readPdf(
    makePdf([[{ text: 'DRAFT', x: 60, y: 200, size: 90, angle: 45 }, ...table.toReversed()]]),
  );
  const texts = page?.texts.filter(({ angle }) => angle === 0) ?? [];
  assert.deepEqual(toGrid(texts), [
    ['Month', 'Oil (kb/d)', 'Gas'],
    ['JANUARY', '1,234.50', '-'],
    ['FEBRUARY', '', '(0.00)'],
  ]);
});

const at = (text: string, x: number, y: number, width = 20, size = 8): PdfText => ({
  text,
  x,
  y,
  width,
  size,
  angle: 0,
  font: '',
});

test('texts on almost the same line are one row, in order from the left', () => {
  const rows = rowsOf([at('b', 50, 10.4), at('a', 10, 10), at('c', 10, 20)]);
  assert.deepEqual(
    rows.map((row) => row.map(({ text }) => text)),
    [['a', 'b'], ['c']],
  );
});

test('columns are the stretches between strips without text', () => {
  const texts = [
    at('wide', 10, 10, 30),
    at('in it', 15, 20, 5),
    at('next', 60, 10),
    at('near', 80.5, 20),
  ];
  assert.deepEqual(columnsOf(texts), [
    { from: 10, to: 40 },
    { from: 60, to: 100.5 },
  ]);
  assert.equal(columnsOf(texts, 0.4).length, 3);
});

test('two texts in one cell are joined, and a text outside the columns stops the reading', () => {
  const columns = [
    { from: 0, to: 50 },
    { from: 60, to: 100 },
  ];
  assert.deepEqual(toGrid([at('Rig', 0, 10), at('Move', 25, 10)], columns), [['Rig Move', '']]);
  assert.throws(() => toGrid([at('9', 200, 10)], columns), /"9" at 200, 10 is outside the columns/);
});

test('a file that is not a PDF, or only a part of one, is refused', async () => {
  await assert.rejects(readPdf(Buffer.from('<html></html>')), /is not a PDF/);
  const whole = makePdf([
    [{ text: 'JANUARY 10', x: 40, y: 40 }],
    [{ text: 'FEBRUARY 20', x: 40, y: 40 }],
  ]);
  assert.equal((await readPdf(whole)).length, 2);
  for (const length of [whole.length - 10, whole.length - 400, 900])
    await assert.rejects(readPdf(whole.subarray(0, length)), /is cut off; download it again/);
  // Some programs add a few bytes after the end.
  assert.equal((await readPdf(Buffer.concat([whole, Buffer.alloc(200)]))).length, 2);
});
