import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../../scripts/lib/bundle.ts';
import { loadData } from '../../../../src/data/load.ts';
import {
  convert,
  readAmount,
  units,
  unitsFor,
  type UnitId,
} from '../../../../src/web/pages/glossary/conversion.ts';

const to = (amount: number, from: UnitId, unit: UnitId) => {
  const found = convert(amount, from).find((item) => item.unit === unit);
  assert.ok(found, `${from} to ${unit}`);
  return found;
};

test('every factor of the source comes out as it is printed', () => {
  // Conversion factors of the U.S. Geological Survey, pages CF-4 and CF-5.
  const printed: [UnitId, UnitId, number][] = [
    ['barrels', 'tonnes', 0.136],
    ['tonnes', 'barrels', 7.33],
    ['barrels', 'cubic-metres', 0.159],
    ['barrels', 'litres', 159],
    ['cubic-metres', 'barrels', 6.29],
    ['litres', 'barrels', 0.00629],
    ['scf', 'gas-cubic-metres', 0.0283],
    ['gas-cubic-metres', 'scf', 35.3],
    ['cubic-metres', 'cubic-feet', 35.3],
    ['boe', 'scf', 6000],
  ];
  for (const [from, unit, factor] of printed)
    assert.deepEqual(to(1, from, unit), { unit, value: factor, exact: false }, `${from} ${unit}`);
});

test('multiples of one unit are exact, and everything else has three digits', () => {
  assert.deepEqual(to(1716.74, 'thousand-barrels', 'barrels'), {
    unit: 'barrels',
    value: 1_716_740,
    exact: true,
  });
  assert.deepEqual(to(8.19, 'bscf', 'mmscf').value, 8190);
  assert.equal(to(0.1, 'mmscf', 'scf').value, 100_000);
  // The example of the term "Barrel of oil equivalent": 1.37 million.
  assert.equal(to(8.19, 'bscf', 'boe').value, 1_370_000);
  // The example of the term "Barrel": 273 million litres.
  assert.equal(to(1716.74, 'thousand-barrels', 'litres').value, 273_000_000);
});

test('a way there and back ends where it began', () => {
  for (const kind of ['liquid', 'gas'] as const)
    for (const from of unitsFor(kind))
      for (const { unit, value } of convert(250, from)) {
        const back = to(value, unit, from).value;
        assert.ok(Math.abs(back - 250) <= 2.5, `${from} to ${unit} and back: ${back}`);
      }
});

test('a liquid never turns into gas', () => {
  for (const { unit } of convert(1, 'barrels')) assert.equal(units[unit].kind, 'liquid');
  for (const { unit } of convert(1, 'scf')) assert.equal(units[unit].kind, 'gas');
});

test('an amount is read as people write it, and nothing is guessed', () => {
  for (const [text, amount] of [
    ['1716.74', 1716.74],
    ['1,716.74', 1716.74],
    [' 12,000,000 ', 12e6],
    ['0', 0],
    ['007', 7],
    ['1000000000000', 1e12],
  ] as const)
    assert.equal(readAmount(text), amount, text);
  for (const text of [
    '',
    '1716,74',
    '1,71',
    '-1',
    '1e9',
    '1 000',
    '.',
    '5.',
    'many',
    '1000000000001',
  ])
    assert.equal(readAmount(text), undefined, text);
});

test('the sources that the converter names may be shown and are on record', async () => {
  const { sources } = await loadData(join(root, 'data'));
  const factors = sources.find(({ id }) => id === 'usgs-energy-abbreviations');
  assert.equal(factors?.terms.policy, 'publish');
});
