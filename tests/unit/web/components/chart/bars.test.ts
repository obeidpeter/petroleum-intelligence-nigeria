// Bars for the parts of a total and for years.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  noteOnStatus,
  planBars,
  restOf,
  showBars,
  toBarRows,
  type BarsData,
} from '../../../../../src/web/components/chart/bars.ts';
import { textWidth } from './examples.ts';

const data: BarsData = {
  ...{ title: 'Where it went, May 2025', of: 'Part', unit: 'MMSCF', digits: 2 },
  bars: [
    { name: 'Sold', value: 60 },
    { name: 'Flared', value: 15, status: 'provisional', note: 'offshore only' },
    { name: 'Lost', value: null },
  ],
  total: { name: 'All', value: 75.01 },
  rest: { name: 'Left over', value: 0.01 },
};

test('the longest bar takes the whole width, and a part has its share of the total', () => {
  assert.deepEqual(
    showBars(data).map(({ name, length, figure, share, words }) => [
      ...[name, length, figure, share, words],
    ]),
    [
      ['Sold', 1, '60.00', '80.0%', ''],
      ['Flared', 0.25, '15.00', '20.0%', 'offshore only, provisional'],
      ['Lost', 0, 'no figure printed', undefined, ''],
      ['Left over', 0, '0.01', '0.0%', ''],
      ['All', 0, '75.01', '100.0%', ''],
    ],
  );
});

test('a status that all of them have is said once', () => {
  assert.equal(noteOnStatus(data), 'An open bar is provisional and can still change.');
  const { total, ...counts } = data;
  assert.ok(total);
  const same: BarsData = {
    ...counts,
    bars: data.bars.map((bar) => (bar.value === null ? bar : { ...bar, status: 'provisional' })),
  };
  assert.equal(noteOnStatus(same), 'All figures are provisional and can still change.');
  assert.deepEqual(
    showBars(same).map(({ words }) => words),
    ['', 'offshore only', '', ''],
  );
  assert.equal(noteOnStatus({ ...data, bars: data.bars.slice(0, 1) }), undefined);
});

test('bars without a single figure have no length', () => {
  const bars = [
    { name: 'a', value: 0 },
    { name: 'b', value: null },
  ];
  const { total, rest, ...counts } = data;
  assert.ok(total && rest);
  assert.deepEqual(
    showBars({ ...counts, bars }).map(({ length }) => length),
    [0, 0],
  );
});

test('only a difference that rounding can explain is called rounding', () => {
  // Each of the three figures can be off by half of the last digit: 0.015 together.
  assert.equal(restOf([1.11, 2.22], 3.33, 2), undefined);
  assert.deepEqual(restOf([0.1, 0.2], 0.3, 2), undefined);
  assert.deepEqual(restOf([1.11, 2.22], 3.34, 2), {
    name: 'Left over by the publisher’s rounding',
    value: 0.01,
  });
  assert.deepEqual(restOf([1.11, 2.22], 3.31, 2), {
    name: 'In the parts and not in the total',
    value: -0.02,
  });
  assert.deepEqual(restOf([1.11, 2.22], 4.33, 2), {
    name: 'In the total and in none of the parts',
    value: 1,
  });
});

test('the file has every row with its share, status, note and source', () => {
  const source = { id: 'a', name: 'a', publisher: 'P', title: 'T', url: 'https://a.example/' };
  const rows = toBarRows(data, [{ ...source, readOn: '2025-08-01' }]);
  const cited = 'P, T. https://a.example/ (read on 1 August 2025).';
  assert.deepEqual(rows, [
    ['Part', 'MMSCF', 'Share, %', 'Status', 'Note', 'Source'],
    ['Sold', 60, 79.99, 'reported', undefined, cited],
    ['Flared', 15, 20, 'provisional', 'offshore only', cited],
    ['Lost', null, null, 'no figure printed', undefined, cited],
    ['Left over', 0.01, 0.01, 'calculated', undefined, cited],
    ['All', 75.01, 100, 'reported', undefined, cited],
  ]);
});

test('the image has room for the names, the bars and the figures', () => {
  const { shapes, height } = planBars(showBars(data), { width: 600, rem: 1, textWidth });
  const blocks = shapes.flatMap((shape) => (shape.kind === 'block' ? [shape] : []));
  assert.equal(blocks.length, 2);
  assert.equal(blocks[1]?.open, true);
  assert.equal(blocks[1].width, (blocks[0]?.width ?? 0) / 4);
  const figures = shapes.flatMap((shape) =>
    shape.kind === 'text' && shape.anchor === 'end' && shape.at[0] < 600
      ? [shape.at[0] - textWidth(shape.text)]
      : [],
  );
  for (const { at, width } of blocks) assert.ok(at[0] + width < Math.min(...figures));
  assert.ok(shapes.every((shape) => shape.kind === 'path' || shape.at[1] < height));
});
