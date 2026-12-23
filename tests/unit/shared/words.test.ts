import assert from 'node:assert/strict';
import test from 'node:test';
import { compareMonths } from '../../../src/shared/change.ts';
import { spellOutUnit, wordsOfUnit } from '../../../src/shared/units.ts';
import { units } from '../../../src/data/checks/units.ts';
import {
  amountInWords,
  amountsInWords,
  changeText,
  describeChange,
  describeFigure,
  describeMissing,
  explainUnit,
  formatComparison,
  headline,
  missingWords,
  labelInText,
  nameInText,
  questionFor,
  stateFigure,
  upperFirst,
  type MissingReason,
} from '../../../src/shared/words.ts';
import { makeShown } from '../../fixtures/shown.ts';

const oil = { unit: 'kb/d', digits: 2 };
const gas = { unit: 'Bscf/d', digits: 3 };
const share = { unit: '%', digits: 1 };
const rigs = { unit: 'rigs', digits: 0 };

test('a name keeps its capital inside a sentence when it is an abbreviation or a proper name', () => {
  const names = ['Crude oil', 'LPG supply', 'Bonny Light price', 'Condensate', 'Gas (NUPRC)'];
  assert.deepEqual(
    names.map((shortName) => nameInText({ shortName })),
    ['crude oil', 'LPG supply', 'Bonny Light price', 'condensate', 'gas (NUPRC)'],
  );
  assert.deepEqual(['Oil & gas fields', 'LNG plants'].map(labelInText), [
    'oil & gas fields',
    'LNG plants',
  ]);
  assert.equal(upperFirst('gas flared'), 'Gas flared');
  assert.equal(upperFirst(''), '');
  assert.equal(headline('gas flared', 'August 2026'), 'Gas flared, August 2026');
  assert.equal(headline('gas flared', ''), 'Gas flared');
});

test('a question names the measure and the month', () => {
  const measure = { shortName: 'Crude oil' };
  assert.equal(questionFor(measure), 'What is the latest figure for crude oil?');
  assert.equal(questionFor(measure, '2026-06'), 'What is the figure for crude oil in June 2026?');
});

test('a figure in a sentence is rounded to within 1% and written out', () => {
  const figures: [number, { unit: string; digits: number }, string][] = [
    [1716.74, oil, '1.72 million barrels a day'],
    [194.32, oil, '194,000 barrels a day'],
    [7.917, gas, '7.9 billion cubic feet a day'],
    [0.592, gas, '590 million cubic feet a day'],
    [1.51, { unit: 'mb/d', digits: 2 }, '1.51 million barrels a day'],
    [2525.28, { unit: 'MMSCF', digits: 2 }, '2.53 billion cubic feet'],
    [5.1, { unit: 'thousand tonnes a day', digits: 1 }, '5,100 tonnes a day'],
    [31, rigs, '31 rigs'],
    [1, rigs, '1 rig'],
    [0, { unit: 'million litres a day', digits: 1 }, '0 litres a day'],
    [27.9021, share, '27.9%'],
    [127.27, { unit: 'US$/barrel', digits: 2 }, 'US$127.27 a barrel'],
    [3, { unit: 'furlongs', digits: 1 }, '3.0 furlongs'],
  ];
  for (const [value, unit, expected] of figures) assert.equal(amountInWords(value, unit), expected);
});

test('no figure moves by more than 1%, whatever its size', () => {
  const digits = 6;
  for (let value = 0.001; value < 5000; value *= 1.037) {
    const said = amountInWords(value, { unit: 'kb/d', digits });
    const [, number = '', size] = /^([\d.,]+) (million |billion )?barrels? a day$/.exec(said) ?? [];
    const factor = { 'million ': 1e6, 'billion ': 1e9 }[size ?? ''] ?? 1;
    const barrels = Number(number.replaceAll(',', '')) * factor;
    assert.ok(Math.abs(barrels / (value * 1000) - 1) <= 0.0101, `${value} became ${said}`);
  }
});

test('a rounded figure says "about", and an exact one does not', () => {
  const options = { of: 'oil and condensate', about: true };
  assert.equal(
    amountInWords(1716.74, oil, options),
    'about 1.72 million barrels of oil and condensate a day',
  );
  assert.equal(
    amountInWords(1720, oil, options),
    '1.72 million barrels of oil and condensate a day',
  );
  assert.equal(amountInWords(31, rigs, { about: true }), '31 rigs');
});

test('figures of one sentence are rounded alike and stay different', () => {
  assert.deepEqual(amountsInWords([1439.8, 1738.6], oil), [
    '1.44 million barrels a day',
    '1.74 million barrels a day',
  ]);
  // Both would be 1.72 million.
  assert.deepEqual(amountsInWords([1716.74, 1721.3], oil), [
    '1.717 million barrels a day',
    '1.721 million barrels a day',
  ]);
  assert.deepEqual(amountsInWords([1716.74, 1716.74], oil), [
    '1.72 million barrels a day',
    '1.72 million barrels a day',
  ]);
  // A thousand times larger, so it does not need the digits of the small one.
  assert.deepEqual(amountsInWords([1.234, 1234.567], oil), [
    '1,230 barrels a day',
    '1.23 million barrels a day',
  ]);
  assert.deepEqual(amountsInWords([], oil), []);
});

test('every unit of the data can be written out', () => {
  for (const [unit, { displays }] of Object.entries(units))
    for (const name of [unit, ...displays.map((display) => display.unit)]) {
      const isWritten = name === 'US$/barrel' || Boolean(wordsOfUnit(name));
      assert.ok(isWritten, `${name} has no words in src/shared/units.ts`);
      // An abbreviation has capitals or a stroke. The words for it have neither.
      if (/[A-Z/$]/.test(name)) assert.doesNotMatch(spellOutUnit(name), /[/$]|[A-Z]{3}/, name);
    }
});

test('a unit is explained when it is an abbreviation', () => {
  const volume = makeShown({
    from: '2025-01',
    rows: [1],
    unit: 'MMSCF',
    quantity: 'volume',
    perDay: { unit: 'Bscf/d', divisor: 1000 },
  });
  assert.equal(explainUnit(oil), 'kb/d is thousand barrels a day.');
  assert.equal(
    explainUnit(volume),
    'Bscf/d is billion standard cubic feet a day: the volume of the month divided by its days.',
  );
  assert.equal(explainUnit(rigs), undefined);
});

test('a figure is stated as published, with its month and its status', () => {
  const months = [
    { period: '2026-11', value: 1716.74, status: 'provisional' },
    { period: '2026-12', value: null, status: 'not_yet_published' },
  ] as const;
  assert.deepEqual(
    months.map((month) => describeFigure(month, oil)),
    ['1,716.74 kb/d in November 2026, provisional', 'not published yet for December 2026'],
  );
});

test('a citation gives the published volume before the daily average', () => {
  const sold = makeShown({
    from: '2026-08',
    rows: [62_000, null],
    unit: 'MMSCF',
    quantity: 'volume',
    perDay: { unit: 'Bscf/d', divisor: 1000 },
    shortName: 'Gas sold',
  });
  const rate = makeShown({ from: '2026-08', rows: [1716.74], shortName: 'Oil' });
  assert.deepEqual(
    [...sold.months.map((month) => stateFigure(sold, month)), stateFigure(rate, rate.months[0]!)],
    [
      'Gas sold in full, August 2026: 62,000 MMSCF, which is 2.00 Bscf/d, reported',
      'Gas sold in full, September 2026: no usable figure',
      'Oil in full, August 2026: 1,716.74 kb/d, reported',
    ],
  );
});

const compare = (before: number | null, now: number | null) =>
  compareMonths(
    [
      { period: '2026-10', value: before },
      { period: '2026-11', value: now },
    ],
    '2026-10',
    '2026-11',
  );

test('a change says its direction, its size and the month it starts from', () => {
  const rows: [number | null, number | null, typeof oil, string, string][] = [
    // 29.03 ÷ 1,687.71 = 1.72%.
    [
      1687.71,
      1716.74,
      oil,
      'up 29.03 kb/d (1.7%) from October 2026',
      '+29.03 (+1.7%) from October 2026',
    ],
    [20, 15, rigs, 'down 5 rigs (25.0%) from October 2026', '−5 (−25.0%) from October 2026'],
    [
      7.5,
      7.1,
      share,
      'down 0.4 percentage points from October 2026',
      '−0.4 percentage points from October 2026',
    ],
    [0, 5, rigs, 'up 5 rigs from October 2026', '+5 from October 2026'],
    [5, 5, rigs, 'unchanged from October 2026', 'unchanged from October 2026'],
    [7.51, 7.53, share, 'almost unchanged from October 2026', 'almost unchanged from October 2026'],
    [
      null,
      5,
      rigs,
      'no figure for October 2026 to compare with',
      'no figure for October 2026 to compare with',
    ],
  ];
  for (const [before, now, unit, sentence, short] of rows) {
    assert.equal(describeChange(compare(before, now), unit), sentence);
    assert.equal(formatComparison(compare(before, now), unit), short);
  }
});

test('the size of a change can have more digits', () => {
  assert.equal(changeText({ by: 29.03, percent: 1.7201 }, oil, 2), 'up 29.03 kb/d (1.72%)');
  assert.equal(changeText({ by: 0 }, oil), 'unchanged');
  assert.equal(changeText({ by: -0.4, percent: -5 }, share), 'down 0.4 percentage points');
});

test('every reason for a missing value has words of its own', () => {
  const reasons = Object.keys(missingWords) as MissingReason[];
  assert.equal(new Set(Object.values(missingWords)).size, reasons.length);
  assert.deepEqual(
    reasons.map((reason) => describeMissing(reason, 'the capacity')),
    [
      'The publisher has not published the capacity yet.',
      'The publisher gives no usable figure for the capacity.',
      'The sources do not state the capacity.',
      'The terms of the publisher do not allow this site to repeat the capacity.',
      'This site does not cover the capacity.',
    ],
  );
});
