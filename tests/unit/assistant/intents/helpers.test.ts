// What the intents share: reading a question for several figures, units, and how figures are named.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  askedIn,
  countsBefore,
  isYesOrNo,
  linksBefore,
  phrasesIn,
  takenAway,
} from '../../../../src/assistant/intents/asked.ts';
import {
  alike,
  cautions,
  commonTime,
  isAlike,
  latestOfAll,
  missingBlocks,
  partOf,
  publishedBlocks,
  summaryOf,
  timeOf,
  titleOf,
  titleTime,
  unitsOf,
} from '../../../../src/assistant/intents/figures.ts';
import { inWantedUnit } from '../../../../src/assistant/intents/wanted.ts';
import type { SeriesView, Span } from '../../../../src/assistant/contract.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import { largeContext, realContext, tagged } from '../../../fixtures/assistant.ts';
import { makeView } from '../../../fixtures/view.ts';

const read = (question: string) => readAndTag(question, largeContext);
const surfaces = (spans: readonly Span[] = []) => spans.map((span) => span.surface);

test('what a question asks for is told apart from what it rules out', () => {
  const asked = askedIn(read('Condensate, not crude oil, in June 2026'));
  assert.deepEqual(surfaces(asked?.measures), ['Condensate']);
  assert.deepEqual(surfaces(asked?.ruledOut), ['crude oil']);
  assert.equal(asked?.negations.length, 1);
  assert.deepEqual(surfaces(askedIn(read('crude oil and gas flared in June 2026'))?.measures), [
    'crude oil',
    'gas flared',
  ]);
});

test('a question that does not say which figure is meant asks for nothing', () => {
  for (const question of [
    // Two names that run into each other are neither a list nor one figure.
    'crude oil production price in June 2026',
    'condensate share of crude oil in June 2026',
    'gas exports by quarter in 2026',
    'gas exports without Rivers State in June 2026',
  ])
    assert.equal(askedIn(read(question)), undefined, question);
  // With their own times, no word has to stand between them.
  assert.ok(askedIn(read('crude oil June 2026 gas exports May 2026')));
});

test('a figure is taken away only where the words say so', () => {
  const expected: [question: string, taken: string[] | undefined][] = [
    ['gas production without the gas flared in June 2026', ['gas flared']],
    ['How much gas is not flared in June 2026?', ['flared']],
    ['condensate, not crude oil, in June 2026', []],
    ['crude oil in June 2026', []],
    // Exports are a part of gas production, so this could mean the rest or the whole.
    ['gas production, not gas exports, in June 2026', undefined],
    ['crude oil in June 2026, not in barrels', undefined],
  ];
  for (const [question, taken] of expected) {
    const asked = askedIn(readAndTag(question, realContext));
    assert.ok(asked, question);
    const spans = takenAway(asked, realContext);
    assert.deepEqual(spans && surfaces(spans), taken, question);
  }
});

test('small words count only where they belong to a figure', () => {
  const question = read('How many barrels of crude oil, converted to litres, and how many rigs?');
  const units = tagged(
    'How many barrels of crude oil, converted to litres, and how many rigs?',
    'unit',
  );
  assert.deepEqual(surfaces(countsBefore(question, units)), ['How many']);
  assert.equal(linksBefore(question, units, ['to', 'into']).length, 1);
  assert.equal(linksBefore(question, units, ['from']).length, 0);
  assert.equal(phrasesIn(question, ['crude oil', 'oil price']).length, 2);
  assert.equal(isYesOrNo(read('So is crude higher than condensate?')), true);
  assert.equal(isYesOrNo(read('Which is higher, crude or condensate?')), false);
});

const oil = makeView('rate', 'kb/d', '2025-01', [1000, 1100, 1200], 'oil');
const gas = makeView('volume', 'MMSCF', '2025-01', [310_000, 280_000], 'gas');
const petrol = makeView('rate', 'million litres a day', '2025-01', [50, 60, 70], 'petrol');
const price = makeView('price', 'US$/barrel', '2025-01', [70.5, 71], 'price');

/** A question about these months of a measure. */
const during = (view: SeriesView, time: string) => partOf(view, tagged(time, 'period'));

test('a unit without "a day" can mean a rate or a volume, and both are found', () => {
  const litres = inWantedUnit(petrol, { unit: 'litres' }, ['2025-01']);
  assert.equal(litres?.view?.measure.unit, 'million litres a day');
  // 1,550 million, in the size that is easier to read.
  assert.equal(litres.volume?.measure.unit, 'billion litres');
  assert.equal(litres.volume.points.get('2025-01')?.value, 1.55);

  const daily = inWantedUnit(gas, { per: 'day' }, ['2025-01']);
  assert.equal(daily?.view?.measure.quantity, 'rate');
  assert.equal(daily.volume, undefined);
  assert.equal(inWantedUnit(oil, { per: 'day' }, ['2025-01'])?.view, oil);
  assert.equal(inWantedUnit(price, { per: 'day' }, ['2025-01']), undefined);
});

test('a unit that nothing can be converted to comes with the reason', () => {
  const tonnes = inWantedUnit(oil, { unit: 'tonnes' }, ['2025-01']);
  assert.equal(tonnes?.view, undefined);
  assert.match(tonnes?.refusal ?? '', /density/);
  assert.equal(inWantedUnit(price, { unit: 'US$' }, ['2025-01'])?.view, price);
});

test('without a time a figure is the latest one', () => {
  assert.deepEqual(partOf(oil, []).months, ['2025-03']);
  assert.deepEqual(partOf(gas, []).months, ['2025-02']);
  assert.equal(latestOfAll([oil, gas]), '2025-02');
  const alone = makeView('rate', 'kb/d', '2020-01', [1]);
  assert.equal(latestOfAll([oil, alone]), undefined);
});

test('a title gives the time once, or after each figure when the times differ', () => {
  const [first, second] = [during(oil, 'January 2025'), during(gas, 'February 2025')];
  const item = (part: typeof first, text: string) => ({ part, text });
  assert.equal(
    titleOf([item(first, 'one'), item(second, 'two')]),
    'Oil one (January 2025) and gas two (February 2025)',
  );
  assert.equal(
    titleOf([item(first, 'one'), item(during(gas, 'January 2025'), 'two')]),
    'January 2025: oil one and gas two',
  );
  assert.equal(commonTime([first, second]), undefined);
  assert.equal(timeOf(during(oil, 'from January to March 2025')), 'January to March 2025');
});

test('a time that is not over yet is "so far", and one without any figure is not', () => {
  assert.equal(titleTime([during(oil, '2025')]), '2025 so far');
  assert.equal(titleTime([during(oil, 'from January to March 2025')]), 'January to March 2025');
  assert.equal(titleTime([during(oil, 'March 2025')]), 'March 2025');
  assert.equal(titleTime([during(oil, '2026')]), '2026');
});

test('a volume is added up over its months, and everything else averaged', () => {
  const total = summaryOf(during(gas, 'from January to February 2025'), largeContext);
  assert.deepEqual([total.by, total.result.value], ['sum', 590_000]);
  const average = summaryOf(during(price, 'from January to February 2025'), largeContext);
  assert.deepEqual([average.by, average.result.value], ['mean', 70.75]);
  assert.equal(summaryOf(during(gas, 'January 2025'), largeContext).by, 'month');
  // Only the months that the other one has, and the third still counts as asked for.
  const shared = summaryOf(during(oil, 'from January to March 2025'), largeContext, [
    '2025-01',
    '2025-02',
  ]);
  assert.deepEqual(shared.result.used, ['2025-01', '2025-02']);
  assert.deepEqual(shared.result.missing, ['2025-03']);
});

test('a missing figure is named with the latest one', () => {
  const [block, ...others] = missingBlocks([during(gas, 'March 2025')]);
  assert.equal(others.length, 0);
  assert.ok(block?.type === 'text');
  assert.equal(
    block.text,
    'There is no figure for gas in March 2025. The latest month is February 2025: 280,000 MMSCF.',
  );
  assert.deepEqual(missingBlocks([]), []);
});

test('two units become one where there is an exact way, and stay apart otherwise', () => {
  const rate = makeView('rate', 'billion cubic feet a day', '2025-01', [5, 6], 'supply');
  const [first, second] = alike([during(gas, 'January 2025'), during(rate, 'January 2025')]);
  assert.equal(first?.view.measure.unit, 'billion cubic feet a day');
  assert.equal(first.view.points.get('2025-01')?.value, 10);
  assert.equal(second?.view, rate);

  const apart = alike([during(oil, 'January 2025'), during(gas, 'January 2025')]);
  assert.equal(isAlike(apart), false);
  assert.equal(
    unitsOf(apart),
    'Oil is in thousand barrels a day (kb/d) and gas is in million cubic feet a month (MMSCF)',
  );
});

test('a converted figure says what the source has and how it was changed', () => {
  const [block] = publishedBlocks(gas, '2025-01', 'Bscf/d');
  assert.ok(block?.type === 'calc');
  assert.equal(
    block.text,
    'The source gives 310,000 MMSCF for gas, January 2025. It is divided by the 31 days of the month.',
  );
  assert.equal(block.value, 310_000);
  assert.deepEqual(publishedBlocks(gas, '2025-01', 'MMSCF'), []);
});

test('a reader is told of a part in its whole and of different publishers', () => {
  const part = (id: string) => partOf(realContext.measures.get(id) as SeriesView, []);
  assert.deepEqual(cautions([part('gas-exports'), part('domestic')], realContext), []);
  assert.deepEqual(cautions([part('gas-exports'), part('gas')], realContext), [
    'Gas exports are part of gross gas.',
  ]);
  assert.deepEqual(cautions([part('gas-flared'), part('gas')], realContext), [
    'Gas flared is part of gross gas.',
  ]);
  // Both are volumes of gas, one for a month and one for an average day.
  assert.match(
    cautions([part('gas-exports'), part('gas-supply')], realContext).join(),
    /^The figures have different publishers: NUPRC for gas exports and NMDPRA for gas supply\./,
  );
  assert.deepEqual(cautions([part('crude'), part('price-crude')], realContext), []);
});
