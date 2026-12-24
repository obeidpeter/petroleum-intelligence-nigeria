// The unit a visitor wants a figure in. The list was written before the tagger. Each line has a
// question, and after "=>" the units in it with the words they are made of. "-" means that no unit is
// asked for, for example because the words are an amount: "a 10 tonne plant".
import assert from 'node:assert/strict';
import test from 'node:test';
import { convert, readUnit, whyNotConverted } from '../../../../src/shared/conversion.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import { tokenise } from '../../../../src/assistant/normalise/tokenise.ts';
import { quantitiesIn } from '../../../../src/assistant/intents/business.ts';
import { amountsIn } from '../../../../src/assistant/taggers/units/read.ts';
import { largeContext, realContext, tagged } from '../../../fixtures/assistant.ts';

const read = (text: string) =>
  tagged(text, 'unit', realContext)
    .map(({ value: { unit, per, unsupported }, surface }) =>
      [unit, per && `per ${per}`, unsupported && 'unsupported', `<${surface.toLowerCase()}>`]
        .filter(Boolean)
        .join(' '),
    )
    .join('; ') || '-';

function check(list: string) {
  const lines = list.split('\n').filter((line) => line.trim());
  const wrong = lines.flatMap((line) => {
    const [text = '', expected = ''] = line.split('=>').map((part) => part.trim());
    const found = read(text);
    return found === expected ? [] : [`${text}\n    expected ${expected}\n    found    ${found}`];
  });
  assert.deepEqual(wrong, [], `${wrong.length} lines`);
}

test('units of oil', () => {
  check(`
    What is the oil production in barrels per day in June 2026? => barrels a day <barrels per day>
    oil production in million barrels per day => million barrels a day <million barrels per day>
    crude in millions of barrels a day => million barrels a day <millions of barrels a day>
    how many barrels of oil were produced in June => barrels <barrels>
    How many million barrels of oil did Nigeria produce => million barrels <million barrels>
    By how many thousand barrels per day did liquids change => thousand barrels a day <thousand barrels per day>
    crude production in bpd => barrels a day <bpd>
    crude production in bopd => barrels a day <bopd>
    crude production in b/d => barrels a day <b/d>
    crude production in bbl/day => barrels a day <bbl/day>
    barrels of crude produced daily => barrels a day <barrels daily>
    oil output in kb/d => thousand barrels a day <kb/d>
    oil output, kbpd => thousand barrels a day <kbpd>
    Crude oil production in mb/d for October 2026 => million barrels a day <mb/d>
    oil in mbpd => million barrels a day <mbpd>
    oil in mmbopd => million barrels a day <mmbopd>
    oil in m b/d => million barrels a day <m b/d>
    crude production in litres => litres <litres>
    crude production in million liters per day => million litres a day <million liters per day>
    crude production in gallons => gallons <gallons>
    crude production in cubic metres => cubic metres <cubic metres>
    crude production in thousand m3 => thousand cubic metres <thousand m3>
    how many barrels can dangote do per day => barrels a day <barrels per day>
    how many barel of oil we dey produce per day => barrels a day <barel per day>
  `);
});

test('units of gas', () => {
  check(`
    What is the gas production in Bscf per day for August 2026? => Bscf/d <bscf per day>
    Convert July 2026 gross gas production to Bscf/d. => Bscf/d <bscf/d>
    Gas production in Bscf for July 2026 => Bscf <bscf>
    gas production in bcf => Bscf <bcf>
    gas production in bcfd => Bscf/d <bcfd>
    gas sales in mmscf => MMSCF <mmscf>
    gas sales in mmscfd => MMSCF/d <mmscfd>
    gas sales in mmcf/d => MMSCF/d <mmcf/d>
    gas sales in million standard cubic feet per day => MMSCF/d <million standard cubic feet per day>
    gas production in billion cubic feet => Bscf <billion cubic feet>
    gas production in tcf => Tscf <tcf>
    gas production in cubic feet => cubic feet <cubic feet>
    gas production in mscf => Mscf <mscf>
    gas production in billion cubic metres => billion cubic metres <billion cubic metres>
    gas production in bcm => billion cubic metres <bcm>
    gas production in cubic meters a day => cubic metres a day <cubic meters a day>
  `);
});

test('a day without a unit, and a scale without one', () => {
  check(`
    How much oil does Nigeria produce per day? => per day <per day>
    daily gas production in August => per day <daily>
    gas production a day => per day <a day>
    average daily gas production => per day <daily>
    how much gas is sold each day => per day <each day>
    gas production every day => per day <every day>
    crude production in millions => million <millions>
    gas sales in billions => billion <billions>
    oil octobr in barrels a day, full number not thousands => barrels a day <barrels a day>; thousand <thousands>
    what is the daily rate of crude production => per day <daily>
    aradel refinery daily output in litres => litres a day <daily litres>
  `);
});

test('units that no figure of the site can be converted to', () => {
  check(`
    gas production in boe => barrels of oil equivalent unsupported <boe>
    gas production in barrels of oil equivalent => barrels of oil equivalent unsupported <barrels of oil equivalent>
    gas production in boepd => barrels of oil equivalent a day unsupported <boepd>
    gas production in mmbtu => million BTU unsupported <mmbtu>
    gas production in joules => joules unsupported <joules>
    gas sales in megawatt hours => megawatt hours unsupported <megawatt hours>
    egbin capacity in megawatts => megawatts unsupported <megawatts>
    oil production in dollars => US$ unsupported <dollars>
    gas sales in naira => naira unsupported <naira>
    how much dollar be lubricant import licence => US$ unsupported <dollar>
  `);
});

// Cooking gas is counted in tonnes, and Bonny Light has a price in dollars. Whether a unit fits the
// measure of the question is for the reply to find out.
test('units that fit some figures of the site and not others', () => {
  check(`
    What was oil production in June 2026 in tonnes? => tonnes <tonnes>
    crude production in metric tons => tonnes <metric tons>
    crude production in kg => kilograms <kg>
    LPG supply in tonnes a day => tonnes a day <tonnes a day>
  `);
  assert.equal(convert(1, 'kb/d', 'tonnes', 30), undefined);
  assert.match(whyNotConverted('kb/d', 'tonnes', 30) ?? '', /density/);
  assert.equal(convert(1, 'thousand tonnes a day', 'tonnes a day'), 1000);
});

test('prices are for a unit', () => {
  check(`
    price of Bonny Light in US dollars per barrel => US$/barrel <us dollars per barrel>
    price of Bonny Light in $/bbl => US$/barrel <$/bbl>
    crude price per barrel => per barrel <per barrel>
    landing cost of PMS per litre this week => per litre <per litre>
    petrol in naira per litre => naira/litre unsupported <naira per litre>
    How much is the gas flaring penalty per mscf? => per Mscf <per mscf>
    CNG station licence to construct, how much per MMSCFD? => per MMSCF/d <per mmscfd>
    LPG price per kg => per kilogram <per kg>
  `);
});

test('an amount is not a unit that is asked for', () => {
  check(`
    licence to operate fee for 10 tonne lpg plant => -
    My station go carry 60,000 litres tank => -
    I want to keep 800 kg of cylinders => -
    I have only 5 million naira => -
    12.5kg gas => -
    a gas plant of three tonnes => -
    did we produce two million barrels => -
    did we produce a million barrels => -
    how many litres are in one barrel => litres <litres>
    how many litres dey inside a barrel of crude => litres <litres>
    Did Nigeria produce 1,687,710 million barrels per day in October? => -
    Is 1,687.71 kb/d the same as 1,687,710 barrels per day? => -
    how much is a barrel of oil => -
    the price is $80 => -
    3 m deep well => -
    how many days does a permit take => -
    what day is it => -
    is the station open every day => -
    how many trucks load per day => -
    B licence => -
    plan b => -
    the D category permit => -
  `);
});

test('the amounts of a question, with the decimals that were written', () => {
  const read = (text: string, others: readonly number[] = []) =>
    amountsIn(readAndTag(text, realContext), others).map(
      ({ value, unit, decimals, start, end }) => [value, unit, decimals, end - start],
    );
  assert.deepEqual(read('Is 1,687.71 kb/d the same as 1,687,710 barrels per day?'), [
    [1687.71, 'thousand barrels a day', 2, 3],
    [1687710, 'barrels a day', 0, 4],
  ]);
  assert.deepEqual(read('was it 1.70 million barrels, or 80 dollars?'), [
    [1.7, 'million barrels', 2, 3],
    [80, 'US$', 0, 2],
  ]);
  assert.deepEqual(read('Were 40 rigs active in 2026?'), [
    [40, undefined, 0, 1],
    [2026, undefined, 0, 1],
  ]);
  // The year belongs to the period, so the caller leaves it out.
  assert.deepEqual(read('Were 40 rigs active in 2026?', [5]), [[40, undefined, 0, 1]]);
  assert.deepEqual(read('What was oil production in June?'), []);
});

test('the N before a sum is naira, and a unit may stand at its number', () => {
  for (const [text, expected] of [
    ['share capital of N2.5m', '2500000 naira'],
    ['I have N750k to spend', '750000 naira'],
    ['is the fee N1,200,000?', '1200000 naira'],
    ['sold for n30m', '30000000 naira'],
    ['a plant of 45mt', '45 tonnes'],
    ['a tank of 33000ltr', '33000 litres'],
    ['a tank of 33000 l', '33000 litres'],
    ['a plant of 60MW', '60 megawatts'],
  ] as const) {
    const [first] = quantitiesIn(readAndTag(text, realContext));
    assert.equal(`${first?.value} ${first?.unit}`, expected, text);
  }
  // A letter in a word or on its own is no sum.
  for (const text of ['an n-type cell', 'n of 20', 'OML 20n'])
    assert.ok(!tokenise(text).some((token) => token.text === 'naira'), text);
});

test('every unit that is recognised can be read by the conversions', () => {
  for (const text of [
    'bpd',
    'mmbopd',
    'bcfd',
    'tcf',
    'bcm',
    'boepd',
    'm3',
    'kg',
    'gallons',
    'mwh',
  ]) {
    const [span] = tagged(`production in ${text}`, 'unit', realContext);
    assert.ok(readUnit(span?.value.unit ?? ''), text);
  }
});

test('whether a unit fits depends on the figures that the site has', () => {
  // The made-up data has prices in dollars, and no weights.
  const own = (text: string, context = largeContext) =>
    tagged(text, 'unit', context).map(({ value }) => value.unsupported ?? false);
  assert.deepEqual(own('oil price in dollars per barrel'), [false]);
  assert.deepEqual(own('cooking gas supply in tonnes'), [true]);
  assert.deepEqual(own('cooking gas supply in tonnes', realContext), [false]);
  assert.deepEqual(own('petrol imports in barrels a day'), [false]);
  assert.equal(convert(1, 'million litres a day', 'barrels a day')?.toFixed(2), '6289.81');
});
