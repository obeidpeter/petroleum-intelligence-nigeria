import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compare,
  expectHeadings,
  readEach,
  readMonth,
  readNumber,
  roundTo,
} from '../../../scripts/ingest/extractor.ts';
import { root } from '../../../scripts/lib/bundle.ts';
import { checkExtractors } from '../../../scripts/lib/extractors.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';

test('numbers are read as they are printed', () => {
  for (const [printed, value] of [
    ['1,234.50', 1234.5],
    [' 5 ,892,185 ', 5892185],
    ['0', 0],
    ['7.10%', 7.1],
    ['(0.21)', -0.21],
    ['-3', -3],
    ['1234567', 1234567],
  ] as const)
    assert.equal(readNumber(printed, 'here'), value, printed);
  assert.ok(Object.is(readNumber('(0.00)', 'here'), 0));
  for (const printed of ['', '-', '#DIV/0!', '12,34', '1,2345', '1.2.3', '(5', '5)', 'n/a', '1e5'])
    assert.throws(() => readNumber(printed, 'here'), /^LayoutError: here: ".*" is not a number$/);
});

test('months are read from full and short names', () => {
  assert.deepEqual(['JANUARY', 'Jan.', ' sept ', 'DEC'].map(readMonth), [1, 1, 9, 12]);
  assert.deepEqual(['TOTAL', 'Ma', '', 'Janus'].map(readMonth), Array(4).fill(undefined));
});

test('headings may differ in case, spaces and line breaks, and in nothing else', () => {
  expectHeadings(['Rig  Move', 'TOTAL\nGAS'], ['Rig Move', 'Total gas'], 'the table');
  assert.throws(
    () => expectHeadings(['Active', undefined], ['Active', 'Total'], 'the table'),
    /the table: column 2 is "", not "Total"/,
  );
  assert.throws(
    () => expectHeadings(['Active'], ['Active', 'Total'], 'the table'),
    /the table: expected 2 columns \(Active \| Total\) and found 1 \(Active\)/,
  );
});

const pair = (at: string, found: number, expected: number) => ({ at, found, expected });
const unit = 'kb/d';

test('a comparison gives the largest difference and passes within the limit', () => {
  const pairs = [pair('2025-01', 10, 10), pair('2025-02', 1.02, 1.01), pair('2025-03', 5, 5)];
  assert.deepEqual(compare('Sum', pairs, 0.01, { unit }), {
    name: 'Sum',
    compared: 3,
    at: '2025-02',
    difference: 0.01,
    allowed: 0.01,
    unit,
    ok: true,
    exceptions: [],
  });
  assert.equal(compare('Sum', pairs, 0.009, { unit }).ok, false);
  assert.equal(compare('Sum', [], 1, { unit }).ok, false, 'nothing was compared');
});

test('an exception is left out of a comparison, and fails once it is no longer one', () => {
  const pairs = [pair('2025-01', 10, 10), pair('2025-02', 8, 5)];
  const known = (except: Record<string, string>) => {
    const { ok, compared, exceptions } = compare('Sum', pairs, 0, { unit, except });
    return { ok, compared, exceptions };
  };
  assert.deepEqual(known({ '2025-02': 'Printed so.' }), {
    ok: true,
    compared: 1,
    exceptions: ['2025-02: 3 apart. Printed so.'],
  });
  assert.deepEqual(known({ '2025-02': 'Printed so.', '2025-01': 'Old.', '2024-01': 'Old.' }), {
    ok: false,
    compared: 0,
    exceptions: [
      '2025-01: no longer differs',
      '2025-02: 3 apart. Printed so.',
      '2024-01: is not among the figures',
    ],
  });
});

test('a problem with a file starts with its name', async () => {
  const files = ['a.pdf', 'b.pdf'].map((name) => toInputFile(name, Buffer.from(name)));
  assert.deepEqual(await readEach(files, ({ bytes }) => bytes.length), [5, 5]);
  const fail = (error: Error) => () => {
    throw error;
  };
  await assert.rejects(
    readEach(files, fail(new Error('is empty'))),
    /LayoutError: a\.pdf: is empty/,
  );
  await assert.rejects(readEach(files, fail(new TypeError('x'))), TypeError);
});

test('arithmetic leaves no noise behind', () => assert.equal(roundTo(0.1 + 0.2, 2), 0.3));

test('a release names an extractor that exists', () => {
  const releases = [
    { id: 'coal-2025', extractor: 'coal' },
    { id: 'no-extractor' },
    { id: 'wrong', extractor: '../secret' },
  ];
  assert.deepEqual(checkExtractors(releases, root), [
    {
      file: 'releases/coal-2025.json',
      field: 'extractor',
      message: 'there is no scripts/ingest/coal/index.ts',
    },
  ]);
});
