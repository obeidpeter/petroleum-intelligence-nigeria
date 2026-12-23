import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dailyAverage,
  headlineQuantity,
  isDailyRate,
  monthTotal,
  spellOutUnit,
  wordsOfUnit,
} from '../../../src/shared/units.ts';

test('daily rates are told apart from volumes', () => {
  assert.equal(isDailyRate('kb/d'), true);
  assert.equal(isDailyRate('Bscf/d'), true);
  assert.equal(isDailyRate('MMSCF'), false);
});

test('volumes and daily rates convert by the days in the month', () => {
  assert.equal(dailyAverage(62, '2026-08'), 2);
  assert.equal(dailyAverage(56, '2026-02'), 2);
  assert.equal(dailyAverage(58, '2024-02'), 2);
  assert.equal(monthTotal(2, '2024-02'), 58);
  assert.equal(monthTotal(dailyAverage(90, '2026-04'), '2026-04'), 90);
  assert.throws(() => dailyAverage(1, '2026-13'), RangeError);
});

test('headline figures use larger daily units', () => {
  assert.deepEqual(headlineQuantity({ value: 1700, unit: 'kb/d' }, '2026-02'), {
    value: 1.7,
    unit: 'm b/d',
  });
  assert.deepEqual(headlineQuantity({ value: 62_000, unit: 'MMSCF' }, '2026-08'), {
    value: 2,
    unit: 'Bscf/d',
  });
  assert.deepEqual(headlineQuantity({ value: 40, unit: 'rigs' }, '2026-08'), {
    value: 40,
    unit: 'rigs',
  });
});

test('a unit is taken apart to write a figure out, and an abbreviation is spelt out', () => {
  assert.deepEqual(wordsOfUnit('kb/d'), { noun: 'barrels', size: 1000, per: 'a day' });
  assert.deepEqual(wordsOfUnit('rigs'), { noun: 'rigs', size: 1 });
  for (const unit of ['%', 'US$/barrel', 'toString']) assert.equal(wordsOfUnit(unit), undefined);
  assert.equal(spellOutUnit('Bscf/d'), 'billion standard cubic feet a day');
  assert.equal(spellOutUnit('million litres a day'), 'million litres a day');
  assert.equal(spellOutUnit('toString'), 'toString');
});
