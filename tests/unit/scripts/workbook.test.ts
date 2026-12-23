import assert from 'node:assert/strict';
import test from 'node:test';
import { readWorkbook } from '../../../scripts/lib/workbook.ts';
import { parseXml } from '../../../scripts/lib/xml.ts';
import { openZip } from '../../../scripts/lib/zip.ts';
import { makeWorkbook, makeZip, monthCell, type FixtureCell } from '../../fixtures/workbook.ts';

test('sheets come with their names, hidden or not, and merged cells', () => {
  const sheets = readWorkbook(
    makeWorkbook([
      { name: 'JANUARY & "MORE"', hidden: true, rows: [] },
      { name: '2025', rows: [['Rig count'], [1]], merged: ['A1:E1'] },
    ]),
  );
  assert.deepEqual(
    sheets.map(({ name, hidden, merged, rows }) => [name, hidden, merged, rows.length]),
    [
      ['JANUARY & "MORE"', true, [], 0],
      ['2025', false, ['A1:E1'], 2],
    ],
  );
});

test('a cell keeps its place and exact value, and an empty one is undefined', () => {
  const [sheet] = readWorkbook(
    makeWorkbook([{ name: 'a', rows: [[], ['Month', null, ' '], [null, 117415.35148273256]] }]),
  );
  assert.deepEqual(sheet?.rows[0], []);
  assert.deepEqual(sheet?.rows[1], [{ at: 'A2', value: 'Month', format: 'General' }]);
  assert.deepEqual(sheet?.rows[2], [
    undefined,
    { at: 'B3', value: 117415.35148273256, format: 'General' },
  ]);
  const [wide] = readWorkbook(
    makeWorkbook([{ name: 'a', rows: [Array.from({ length: 30 }, (_, index) => index)] }]),
  );
  assert.deepEqual(
    [0, 25, 26, 29].map((column) => wide?.rows[0]?.[column]?.at),
    ['A1', 'Z1', 'AA1', 'AD1'],
  );
});

test('the number format tells a fraction from a percentage and a day from a number', () => {
  const cells = [
    { value: 0.9, format: '0.0%', formula: 'A1/B1' },
    { value: 0.9, format: '0.00" % of total"' },
    { value: 1200, format: '_(* #,##0_);[Red](#,##0)' },
    monthCell('2025-10'),
    { value: 61, format: '[$-409]d-mmm-yy' },
    { value: 1200, format: '#,##0 "days"' },
    { value: '#DIV/0!', error: true, formula: 'A1/0' },
  ];
  const [sheet] = readWorkbook(makeWorkbook([{ name: 'a', rows: [cells] }]));
  const [share, quoted, coloured, month, day, days, error] = sheet?.rows[0] ?? [];
  assert.deepEqual([share?.percentage, share?.calculated], [true, true]);
  assert.deepEqual([quoted?.percentage, coloured?.date], [undefined, undefined]);
  assert.deepEqual([month?.date, day?.date, days?.date], ['2025-10-01', '1900-03-01', undefined]);
  assert.deepEqual([error?.value, error?.error], ['#DIV/0!', true]);
});

test('a formula without a result stops the reading, because the cell would look empty', () => {
  const read = (cell: FixtureCell) =>
    readWorkbook(makeWorkbook([{ name: '2025', rows: [[], ['x', cell]] }]))[0]?.rows[1]?.[1];
  assert.throws(
    () => read({ formula: 'A1+1' }),
    /holds a formula that was never calculated, in B2 of the sheet "2025"; open it in Excel/,
  );
  assert.equal(read({ value: 0, formula: 'A1+1' })?.value, 0);
  assert.equal(read({ value: '', formula: 'IF(A1,A1,"")' }), undefined);
});

test('text with signs, line breaks and several looks is read as it is shown', () => {
  const [sheet] = readWorkbook(
    makeWorkbook([
      { name: 'a', rows: [['Gas <b> & "oil"\n(MMSCF)', { value: 'A', formula: 'B1' }]] },
    ]),
  );
  assert.deepEqual(
    sheet?.rows[0]?.map((cell) => cell?.value),
    ['Gas <b> & "oil"\n(MMSCF)', 'A'],
  );
  const files = {
    'xl/workbook.xml':
      '<x:workbook xmlns:r="r"><x:sheets><x:sheet name="s" r:id="r1"/></x:sheets></x:workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="r1" Target="/xl/s.xml"/></Relationships>',
    'xl/s.xml':
      '<x:worksheet><x:sheetData><x:row><x:c t="s"><x:v>0</x:v></x:c><x:c t="inlineStr"><x:is><x:t>own</x:t></x:is></x:c></x:row></x:sheetData></x:worksheet>',
    'xl/sharedStrings.xml':
      '<sst><si><r><t>Rig </t></r><r><rPr/><t>move</t></r><rPh><t>no</t></rPh></si></sst>',
  };
  assert.deepEqual(
    readWorkbook(makeZip(files))[0]?.rows[0]?.map((cell) => [cell?.at, cell?.value]),
    [
      ['A1', 'Rig move'],
      ['B1', 'own'],
    ],
  );
});

test('a file that cannot be read says why', () => {
  const good = makeWorkbook([{ name: 'a', rows: [['x']] }]);
  const damaged = Buffer.from(good);
  damaged.writeUInt8(damaged.readUInt8(60) ^ 1, 60);
  const old = Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(600)]);
  const files: [Buffer, RegExp][] = [
    [Buffer.from('%PDF-1.4 and so on'), /is not a ZIP archive/],
    [good.subarray(0, good.length - 30), /is not a ZIP archive, or is cut off/],
    [damaged, /is damaged: xl\/workbook\.xml does not match its checksum/],
    [old, /is an old Excel file/],
    [makeZip({ 'word/document.xml': '<document/>' }), /is not an Excel workbook/],
  ];
  for (const [file, message] of files) assert.throws(() => readWorkbook(file), message);
});

test('an archive gives nothing for a path it does not hold', () =>
  assert.equal(openZip(makeZip({ 'a.xml': '<a/>' }))('constructor'), undefined));

test('XML is read with its signs, and refused when it is broken or has a document type', () => {
  const root = parseXml(
    '\uFEFF<?xml version="1.0"?><!-- a --><a b="1 &lt; 2"><c><![CDATA[<d>]]></c>&#x20A6;&#49;</a>',
  );
  assert.equal(root.attributes.get('b'), '1 < 2');
  assert.equal(root.children[0]?.text, '<d>');
  assert.equal(root.text, '₦1');
  for (const broken of ['', 'text', '<a>', '<a></b>', '<a/></a>', '<a b=1/>', '<!DOCTYPE a><a/>'])
    assert.throws(() => parseXml(broken), /is not well-formed XML/, broken);
});
