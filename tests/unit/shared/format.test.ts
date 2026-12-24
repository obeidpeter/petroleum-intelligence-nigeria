import assert from 'node:assert/strict';
import test from 'node:test';
import {
  daysBetween,
  formatAnySize,
  formatChange,
  formatCount,
  formatDate,
  formatDateRange,
  formatDaysAway,
  formatFileSize,
  formatIndex,
  formatList,
  formatLocator,
  formatMoney,
  formatMoneyRange,
  formatNaira,
  formatNairaRange,
  formatNumber,
  formatPercentChange,
  formatQuantity,
  formatShare,
} from '../../../src/shared/format.ts';

test('numbers have separators and a fixed number of decimals', () => {
  assert.equal(formatNumber(1716.74), '1,716.74');
  assert.equal(formatNumber(66195), '66,195.00');
  assert.equal(formatNumber(-18.655, 1), '−18.7');
  assert.equal(formatNumber(1234567, 0), '1,234,567');
  assert.equal(formatNumber(0, 3), '0.000');
  assert.equal(formatNumber(-0.001), '0.00');
});

test('a result of any size keeps its digits and gets no others', () => {
  assert.equal(formatAnySize(273_000_000), '273 million');
  assert.equal(formatAnySize(1_716_740), '1.71674 million');
  assert.equal(formatAnySize(43_500), '43,500');
  assert.equal(formatAnySize(1e9), '1 billion');
  assert.equal(formatAnySize(1e12), '1 trillion');
  assert.equal(formatAnySize(0.00629), '0.00629');
  assert.equal(formatAnySize(-7.33), '−7.33');
  assert.equal(formatAnySize(0), '0');
  assert.equal(formatAnySize(1e-15), 'less than 0.000000000001');
});

test('a unit follows its number, and a percent sign touches it', () => {
  assert.equal(formatQuantity(1716.74, 'kb/d', 2), '1,716.74 kb/d');
  assert.equal(formatQuantity(31, 'rigs', 0), '31 rigs');
  assert.equal(formatShare(7.49), '7.5%');
  assert.equal(formatIndex(103.38), '103.4');
});

test('a change always shows its sign, unless it rounds to zero', () => {
  assert.equal(formatChange(29.03, 2), '+29.03');
  assert.equal(formatChange(-0.5, 1), '−0.5');
  assert.equal(formatChange(-1168, 0), '−1,168');
  assert.equal(formatChange(0, 2), '0.00');
  assert.equal(formatChange(0.004, 2), '0.00');
  assert.equal(formatChange(-0.004, 2), '0.00');
  assert.equal(formatPercentChange(1.72), '+1.7%');
  assert.equal(formatPercentChange(-7.3), '−7.3%');
});

test('amounts are written in full with the sign of their currency', () => {
  assert.equal(formatMoney(41_000, 'NGN'), '₦41,000');
  assert.equal(formatMoney(10_500, 'USD'), 'US$10,500');
  assert.equal(formatMoney(0.5, 'USD'), 'US$0.50');
  assert.equal(formatMoney(-2000, 'NGN'), '−₦2,000');
  assert.equal(formatMoneyRange({ currency: 'NGN', low: 5500, high: 5500 }), '₦5,500');
  assert.equal(formatMoneyRange({ currency: 'NGN', low: 2000, high: 5000 }), '₦2,000 to ₦5,000');
  assert.equal(
    formatMoneyRange({ currency: 'USD', low: 2000, high: 5000 }),
    'US$2,000 to US$5,000',
  );
});

test('the size of a file is rounded', () => {
  assert.equal(formatFileSize(312), '312 bytes');
  assert.equal(formatFileSize(48_213), '48 KB');
  assert.equal(formatFileSize(999_499), '999 KB');
  assert.equal(formatFileSize(999_600), '1.0 MB');
  assert.equal(formatFileSize(1_310_000), '1.3 MB');
});

test('dates are written in full, whatever the time zone', () => {
  assert.equal(formatDate('2026-12-23'), '23 December 2026');
  assert.equal(formatDate('2024-02-29'), '29 February 2024');
  assert.throws(() => formatDate('soon'), RangeError);
});

test('several days name the month and the year once where they can', () => {
  assert.equal(formatDateRange('2027-01-11', '2027-01-13'), '11 to 13 January 2027');
  assert.equal(formatDateRange('2027-01-28', '2027-02-02'), '28 January to 2 February 2027');
  assert.equal(formatDateRange('2026-12-30', '2027-01-02'), '30 December 2026 to 2 January 2027');
  assert.equal(formatDateRange('2027-01-15', '2027-01-15'), '15 January 2027');
  assert.equal(formatDateRange('2027-01-15'), '15 January 2027');
  assert.throws(() => formatDateRange('2027-01-15', '2027-01-14'), RangeError);
});

test('the distance of a day from today is in words', () => {
  const today = '2026-12-23';
  assert.equal(formatDaysAway('2027-01-15', today), 'in 23 days');
  assert.equal(formatDaysAway('2026-12-24', today), 'tomorrow');
  assert.equal(formatDaysAway(today, today), 'today');
  assert.equal(formatDaysAway('2026-12-22', today), 'yesterday');
  assert.equal(formatDaysAway('2026-12-11', today), '12 days ago');
  assert.equal(formatDaysAway('2030-12-23', today), 'in 1,461 days');
  assert.equal(daysBetween('2024-02-28', '2024-03-01'), 2);
  assert.equal(daysBetween(today, '2027-01-15'), 23);
  assert.equal(daysBetween(today, today), 0);
  assert.equal(daysBetween('2027-01-15', '2027-01-14'), -1);
  for (const date of ['soon', '2026-02-30', '2026-12', '2026-12-00', '2026-12-1'])
    assert.throws(() => formatDaysAway(date, today), RangeError, date);
});

test('a list has one joint before its last item', () => {
  assert.equal(formatList([]), '');
  assert.equal(formatList(['oil']), 'oil');
  assert.equal(formatList(['oil', 'gas']), 'oil and gas');
  assert.equal(formatList(['oil', 'gas', 'rigs'], 'or'), 'oil, gas or rigs');
});

test('the place in a source goes on after its name, and names keep their capital', () => {
  assert.equal(formatLocator('Page 2, row ABO'), 'page 2, row ABO');
  assert.equal(formatLocator('Regulations 3(4) and 10(1)'), 'regulations 3(4) and 10(1)');
  assert.equal(formatLocator('Table 21, item 4'), 'Table 21, item 4');
  assert.equal(formatLocator('Second Schedule, Table 19'), 'Second Schedule, Table 19');
  assert.equal(formatLocator('Pagegarde'), 'Pagegarde');
});

test('counts up to ten are words', () => {
  assert.equal(formatCount(5, 'layer'), 'five layers');
  assert.equal(formatCount(1, 'layer'), 'one layer');
  assert.equal(formatCount(0, 'route'), 'no routes');
  assert.equal(formatCount(12, 'route'), '12 routes');
  assert.equal(formatCount(2, 'entry', 'entries'), 'two entries');
  assert.equal(formatCount(1, 'entry', 'entries'), 'one entry');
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
    ['₦0', '₦250', '₦5,500', '₦1,234,567', '₦0.50', '−₦300'],
  );
});
