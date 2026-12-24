import assert from 'node:assert/strict';
import test from 'node:test';
import { units } from '../../../src/data/checks/units.ts';
import {
  convert,
  convertRounded,
  digitsFor,
  factorText,
  fullUnit,
  perDay,
  readableUnit,
  readUnit,
  unitInWords,
  whyNotConverted,
} from '../../../src/shared/conversion.ts';

const close = (found: number | undefined, expected: number, text: string) =>
  assert.ok(
    found !== undefined && Math.abs(found - expected) <= Math.abs(expected) * 1e-9,
    `${text}: ${found}, expected ${expected}`,
  );

test('units of the same kind convert exactly', () => {
  const cases: [number, string, string, number][] = [
    [1716.74, 'kb/d', 'barrels a day', 1_716_740],
    [1716.74, 'kb/d', 'million barrels a day', 1.71674],
    [1716.74, 'kb/d', 'm b/d', 1.71674],
    [1.6, 'mb/d', 'kb/d', 1600],
    // The Petroleum Industry Act and the trade use 42 US gallons of 231 cubic inches.
    [1, 'barrels', 'gallons', 42],
    [1, 'barrels', 'litres', 158.987294928],
    [1, 'thousand barrels a day', 'cubic metres a day', 158.987294928],
    [1, 'million litres a day', 'barrels a day', 6289.8107704],
    [250_000, 'MMSCF', 'Bscf', 250],
    [250_000, 'MMSCF', 'Tscf', 0.25],
    [1, 'Mscf', 'cubic feet', 1000],
    // A foot is exactly 0.3048 metres.
    [1, 'Bscf', 'million cubic metres', 28.316846592],
    [2, 'billion cubic feet a day', 'Bscf/d', 2],
    [3, 'thousand tonnes a day', 'kilograms a day', 3_000_000],
    [35, 'rigs', 'rigs', 35],
    [75, 'US$/barrel', 'US$/barrel', 75],
    [38, '%', '%', 38],
  ];
  for (const [value, from, to, expected] of cases) {
    close(convert(value, from, to), expected, `${value} ${from} to ${to}`);
    close(convert(expected, to, from), value, `${expected} ${to} to ${from}`);
  }
});

test('a daily rate and a volume convert with the number of days only', () => {
  close(convert(1700, 'kb/d', 'million barrels', 30), 51, 'a month of oil');
  close(convert(260_400, 'MMSCF', 'Bscf/d', 31), 8.4, 'a day of gas');
  close(convert(260_400, 'MMSCF', 'cubic metres a day', 31), 237_861_511.37, 'in metres');
  assert.equal(convert(1700, 'kb/d', 'million barrels'), undefined);
  assert.match(whyNotConverted('kb/d', 'million barrels') ?? '', /number of days/);
  assert.equal(convert(1700, 'kb/d', 'million barrels', 0), undefined);
});

test('a scale alone keeps the unit of the figure', () => {
  close(convert(1700, 'kb/d', 'million'), 1.7, 'millions');
  close(convert(250_000, 'MMSCF', 'billion'), 250, 'billions');
});

test('a unit is written in full, and as a daily rate', () => {
  const cases: [from: string, to: string, expected: string][] = [
    ['kb/d', 'million', 'million barrels a day'],
    ['m b/d', 'thousand', 'thousand barrels a day'],
    ['MMSCF', 'billion', 'Bscf'],
    ['billion cubic feet a day', 'million', 'MMSCF/d'],
    ['million litres a day', 'billion', 'billion litres a day'],
    ['US$/barrel', 'thousand', 'thousand US$/barrel'],
    ['kb/d', 'litres a day', 'litres a day'],
    ['kb/d', 'joules', 'joules'],
  ];
  for (const [from, to, expected] of cases) assert.equal(fullUnit(from, to), expected);
  assert.equal(perDay('Bscf'), 'Bscf/d');
  assert.equal(perDay('million barrels'), 'million barrels a day');
});

test('the factor between two units is said in words', () => {
  assert.equal(factorText('kb/d', 'litres a day'), 'One barrel is 158.987 litres.');
  assert.equal(
    factorText('MMSCF', 'billion cubic metres'),
    'One cubic foot is 0.0283168 cubic metres.',
  );
  assert.equal(factorText('litres', 'gallons'), 'One litre is 0.264172 US gallons.');
  assert.equal(factorText('tonnes', 'kilograms'), 'One tonne is 1,000 kilograms.');
  assert.equal(factorText('litres', 'barrels'), 'One litre is 0.00628981 barrels.');
  assert.equal(factorText('kb/d', 'barrels a day'), undefined);
  assert.equal(factorText('kb/d', 'tonnes'), undefined);
});

test('a long number gets a larger unit', () => {
  const cases: [unit: string, largest: number, expected: string][] = [
    ['barrels a day', 1_716_740, 'barrels a day'],
    ['litres a day', 272_939_000, 'million litres a day'],
    ['litres', 8.4e9, 'billion litres'],
    ['cubic feet', 2.4e11, 'Bscf'],
    ['cubic feet a day', 3e12, 'Tscf/d'],
    // It has a scale that somebody asked for.
    ['thousand barrels', 53_000_000, 'thousand barrels'],
    ['joules', 5, 'joules'],
    ['furlongs', 1e9, 'furlongs'],
  ];
  for (const [unit, largest, expected] of cases)
    assert.equal(readableUnit(unit, largest), expected);
});

test('what cannot be converted has a reason', () => {
  const cases: [string, string, RegExp][] = [
    ['kb/d', 'tonnes a day', /density/],
    ['kb/d', 'tonnes', /density/],
    ['thousand tonnes a day', 'barrels a day', /density/],
    ['MMSCF', 'barrels of oil equivalent', /energy/],
    ['MMSCF', 'million BTU', /energy/],
    ['MMSCF', 'barrels', /liquid/],
    ['kb/d', 'cubic feet a day', /gas/],
    ['kb/d', 'US$', /money/],
    ['US$/barrel', 'naira/barrel', /exchange rate/],
    ['US$/barrel', 'US$/litre', /./],
    ['rigs', 'barrels', /./],
    ['days', 'barrels a day', /./],
    ['kb/d', 'firkins', /firkins/],
  ];
  for (const [from, to, reason] of cases) {
    assert.equal(convert(1, from, to, 30), undefined, `${from} to ${to}`);
    const text = whyNotConverted(from, to) ?? '';
    assert.match(text, reason, `${from} to ${to}`);
    assert.match(text, /^[A-Z].*\.$/, text);
  }
  assert.equal(whyNotConverted('kb/d', 'barrels a day'), undefined);
});

test('every unit that a series may have, and may be shown in, is known', () => {
  for (const [unit, { displays }] of Object.entries(units))
    for (const { unit: shown, divisor, perDay } of displays) {
      assert.ok(readUnit(unit), unit);
      // The page divides in its own way, and must come to the same.
      close(convert(1, unit, shown, 30), 1 / divisor / (perDay ? 30 : 1), `${unit} in ${shown}`);
    }
});

test('a converted figure keeps about four digits', () => {
  assert.deepEqual(
    [1.71674, 0.0271, 55.38, 1_716_740, 254.76, 0].map(digitsFor),
    [3, 4, 2, 0, 1, 0],
  );
});

test('a unit is written out for readers who do not know its abbreviation', () => {
  assert.deepEqual(
    ['m b/d', 'kb/d', 'Bscf/d', 'MMSCF', 'million litres a day', 'rigs'].map(unitInWords),
    [
      'million barrels a day',
      'thousand barrels a day',
      'billion cubic feet a day',
      'million cubic feet',
      'million litres a day',
      'rigs',
    ],
  );
});

test('the factors of the published table agree with the exact ones in their three digits', () => {
  for (const [substance, from, to] of [
    ['liquid', 'barrels', 'litres'],
    ['liquid', 'thousand barrels', 'cubic metres'],
    ['gas', 'MMSCF', 'cubic metres'],
    ['gas', 'million cubic metres', 'Bscf'],
  ] as const)
    for (const [a, b] of [
      [from, to],
      [to, from],
    ] as const)
      for (const value of [1, 7, 42, 1716.74]) {
        const [found, exact] = [convertRounded(value, substance, a, b), convert(value, a, b) ?? 0];
        const text = `${value} ${a} to ${b}`;
        assert.equal(found?.exact, false, text);
        // Half of the third digit for the result, and as little again for the factor.
        assert.ok(Math.abs((found?.value ?? 0) / exact - 1) < 0.006, `${text}: ${found?.value}`);
      }
});

test('the published table converts what a definition cannot, and says that it is rounded', () => {
  assert.equal(convert(1, 'tonnes', 'barrels'), undefined);
  assert.deepEqual(convertRounded(1, 'liquid', 'tonnes', 'barrels'), { value: 7.33, exact: false });
  assert.equal(convert(1, 'barrels of oil equivalent', 'cubic feet'), undefined);
  assert.deepEqual(convertRounded(1, 'gas', 'barrels of oil equivalent', 'cubic feet'), {
    value: 6000,
    exact: false,
  });
  // Multiples of one unit have no factor that could be rounded.
  assert.deepEqual(convertRounded(1716.74, 'liquid', 'thousand barrels', 'barrels'), {
    value: 1_716_740,
    exact: true,
  });
});

test('the published table converts no liquid into gas, no rate and no other unit', () => {
  for (const [substance, from, to] of [
    ['liquid', 'barrels', 'barrels of oil equivalent'],
    ['gas', 'barrels of oil equivalent', 'barrels'],
    ['gas', 'cubic feet', 'tonnes'],
    ['liquid', 'kb/d', 'barrels'],
    ['liquid', 'barrels', 'gallons'],
    ['liquid', 'barrels', 'US$'],
    ['liquid', 'barrels', 'nothing'],
    ['liquid', '', 'barrels'],
  ] as const)
    assert.equal(convertRounded(1, substance, from, to), undefined, `${from} to ${to}`);
});
