import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCount,
  formatDate,
  formatMoney,
  formatMoneyRange,
  formatNaira,
  formatNairaRange,
  formatNumber,
} from '../../../src/shared/format.ts';

test('numbers have separators and a fixed number of decimals', () => {
  assert.equal(formatNumber(1716.74), '1,716.74');
  assert.equal(formatNumber(66195), '66,195.00');
  assert.equal(formatNumber(-18.655, 1), '-18.7');
  assert.equal(formatNumber(1234567, 0), '1,234,567');
  assert.equal(formatNumber(0, 3), '0.000');
});

test('dates are written in full, whatever the time zone', () => {
  assert.equal(formatDate('2026-12-23'), '23 December 2026');
  assert.equal(formatDate('2024-02-29'), '29 February 2024');
  assert.throws(() => formatDate('soon'), RangeError);
});

test('counts up to ten are words', () => {
  assert.equal(formatCount(5, 'layer'), 'five layers');
  assert.equal(formatCount(1, 'layer'), 'one layer');
  assert.equal(formatCount(0, 'route'), 'no routes');
  assert.equal(formatCount(12, 'route'), '12 routes');
});

test('naira amounts are shortened to millions or thousands', () => {
  assert.equal(formatNaira(2_500_000), '₦2.5m');
  assert.equal(formatNaira(1_000_000), '₦1m');
  assert.equal(formatNaira(800_000), '₦800k');
  assert.equal(formatNairaRange([800_000, 12_000_000]), '₦800k–₦12m');
});

test('amounts of money are written in full, in both currencies', () => {
  assert.deepEqual(
    [0, 250, 5500, 1_234_567, 0.5, -300].map((amount) => formatMoney(amount, 'NGN')),
    ['₦0', '₦250', '₦5,500', '₦1,234,567', '₦0.50', '-₦300'],
  );
  assert.equal(formatMoney(10_500, 'USD'), 'US$10,500');
  assert.equal(formatMoneyRange(5500, 10_000, 'NGN'), '₦5,500 to ₦10,000');
  assert.equal(formatMoneyRange(100, 100, 'USD'), 'US$100');
});
