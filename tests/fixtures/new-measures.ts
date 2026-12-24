// A hundred questions about the measures and tables that came after the first four series: the years
// from 2021, rigs, fuel supply, the crude price, flaring and the tables. Every figure is worked out
// from data/ by the rules of the golden set, so none is typed here and none comes from src/.
import { evaluate, type Facts } from '../golden/lib/facts.ts';
import type { Expectation, GoldenCase, PeriodRule, ValueRule } from '../golden/lib/types.ts';

type Over = (measure: string, over: PeriodRule) => ValueRule;
const by =
  (fn: 'max' | 'min' | 'mean' | 'sum'): Over =>
  (measure, over) => ({ fn, measure, over });
const [max, min, mean, sum] = [by('max'), by('min'), by('mean'), by('sum')];
const at = (measure: string, period: string): ValueRule => ({ fn: 'value', measure, period });
const less = (a: ValueRule, b: ValueRule): ValueRule => ({ fn: 'diff', a, b });
const percentOf = (a: ValueRule, b: ValueRule): ValueRule => ({
  fn: 'ratio',
  a,
  b,
  percent: true,
});
const cell = (table: string, path: string): ValueRule => ({
  fn: 'data',
  file: `tables/${table}`,
  path: `rows.${path}`,
});
const year = (value: number) => ({ year: value });

interface Expected extends Partial<Expectation> {
  /** A table answers in words: "#" stands for the amount. */
  says?: readonly [text: string, amount: ValueRule];
}

type Case = readonly [
  question: string,
  expect: Expected,
  /** A month that is not published yet. Once data/ has it, its figure is the answer. */
  until?: { measure: string; period: string },
];

/** The figure of one month. */
const point = (question: string, measure: string, period: string): Case => [
  question,
  { measures: [measure], periods: period, values: [at(measure, period)] },
];
/** A figure worked out over several months. */
const over = (question: string, rule: ValueRule & { measure: string; over: PeriodRule }): Case => [
  question,
  { measures: [rule.measure], periods: rule.over, values: [rule] },
];
const overWith = (question: string, how: Over, measure: string, months: PeriodRule): Case =>
  over(question, how(measure, months) as ValueRule & { measure: string; over: PeriodRule });
/** Something that data/ does not hold. */
const none = (question: string, more: Partial<Expectation> = {}): Case => [
  question,
  { kind: 'not_covered', ...more },
];
const notYet = (question: string, measure: string, period: string): Case => [
  question,
  { kind: 'not_covered' },
  { measure, period },
];
const said = (question: string, text: string, table: string, path: string): Case => [
  question,
  { says: [text, cell(table, path)] },
];
const values = (question: string, ...rules: ValueRule[]): Case => [question, { values: rules }];

const history: Case[] = [
  point('What was gross gas production in March 2021?', 'gas', '2021-03'),
  overWith('How much gas did Nigeria produce in 2022?', sum, 'gas', year(2022)),
  overWith('average monthly gas production in 2023', mean, 'gas', year(2023)),
  values('Compare gas production in 2021 and 2025', sum('gas', year(2021)), sum('gas', year(2025))),
  overWith('Which month since 2021 had the highest gas production?', max, 'gas', {
    from: '2021-01',
    to: 'latest',
  }),
  overWith('lowest gas production in 2024', min, 'gas', year(2024)),
  point('Central Bank crude oil production in June 2021', 'crude-cbn', '2021-06'),
  point('According to CBN, what was crude production in December 2022?', 'crude-cbn', '2022-12'),
  overWith(
    'average crude oil production in 2022 from the Central Bank figures',
    mean,
    'crude-cbn',
    year(2022),
  ),
  [
    'What was crude oil production in May 2021?',
    { kind: ['answer', 'not_covered'], mentions: ['Central Bank'] },
  ],
  point('oil and condensate production in January 2024', 'combined', '2024-01'),
  values(
    'How did oil production change from January 2024 to January 2026?',
    at('combined', '2024-01'),
    at('combined', '2026-01'),
    less(at('combined', '2026-01'), at('combined', '2024-01')),
  ),
  overWith('domestic gas sales in 2021', sum, 'domestic', year(2021)),
  point('gas exports in August 2022', 'gas-exports', '2022-08'),
  point('associated gas production in October 2023', 'gas-associated', '2023-10'),
  values(
    'What share of gas production was associated gas in 2024?',
    percentOf(sum('gas-associated', year(2024)), sum('gas', year(2024))),
  ),
  overWith('non-associated gas in Q1 2022', sum, 'gas-nonassociated', { quarter: '2022-Q1' }),
  point('gas used in the field in July 2023', 'gas-field-use', '2023-07'),
  none('gas shrinkage in November 2024'),
  values('which year had the most gas production, 2021, 2022 or 2023?', sum('gas', year(2021))),
  point('condensate production in August 2024', 'condensate', '2024-08'),
  ['Has gas production risen since 2021?', { measures: ['gas'] }],
  overWith('average Central Bank crude production for 2023', mean, 'crude-cbn', year(2023)),
];

const rigs: Case[] = [
  point('How many active rigs were there in March 2026?', 'rigs-active', '2026-03'),
  point('how many rigs are active in Nigeria', 'rigs-active', 'latest'),
  point('active rig count in June 2024', 'rigs-active', '2024-06'),
  point('How many rigs were stacked in January 2024?', 'rigs-stacked', '2024-01'),
  point('rigs on standby February 2026', 'rigs-standby', '2026-02'),
  point('rigs on the move, latest', 'rigs-moving', '2026-03'),
  point('total number of rigs listed in March 2025', 'rigs-total', '2025-03'),
  none('How many rigs were active in November 2025?'),
  notYet('How many rigs are active in December 2026?', 'rigs-active', '2026-12'),
  overWith('average number of active rigs in 2024', mean, 'rigs-active', year(2024)),
  overWith('month with the most active rigs in 2025', max, 'rigs-active', year(2025)),
  values(
    'compare active rigs in March 2025 and March 2026',
    at('rigs-active', '2025-03'),
    at('rigs-active', '2026-03'),
    less(at('rigs-active', '2026-03'), at('rigs-active', '2025-03')),
  ),
  values(
    'What share of the rigs were active in March 2026?',
    percentOf(at('rigs-active', '2026-03'), at('rigs-total', '2026-03')),
  ),
  none('How many rigs did Shell have in March 2026?'),
  values(
    'did the number of active rigs go up between January 2024 and March 2026?',
    less(at('rigs-active', '2026-03'), at('rigs-active', '2024-01')),
  ),
  point('how many rigs dey active now', 'rigs-active', 'latest'),
  overWith('fewest stacked rigs in 2024', min, 'rigs-stacked', year(2024)),
];

const fuel: Case[] = [
  point('How much petrol was imported in November 2026?', 'petrol-imports', '2026-11'),
  point('petrol supply in October 2026', 'petrol-supply', '2026-10'),
  point('petrol from domestic refineries, November 2026', 'petrol-supply-domestic', '2026-11'),
  values(
    'What share of petrol supply came from domestic refineries in November 2026?',
    percentOf(at('petrol-supply-domestic', '2026-11'), at('petrol-supply', '2026-11')),
  ),
  overWith('average petrol consumption in the last 12 months', mean, 'petrol-consumption', {
    lastN: 12,
  }),
  point('days of petrol stock in November 2026', 'petrol-stock-days', '2026-11'),
  point('how many days of diesel do we have in stock?', 'diesel-stock-days', 'latest'),
  point('diesel imports in January 2025', 'diesel-imports', '2025-01'),
  overWith('average diesel supply in 2026', mean, 'diesel-supply', year(2026)),
  point('cooking gas supply in September 2026', 'lpg-supply', '2026-09'),
  point('latest LPG imports', 'lpg-imports', 'latest'),
  point(
    'how much cooking gas came from domestic plants in June 2026',
    'lpg-supply-domestic',
    '2026-06',
  ),
  point('aviation fuel supply in November 2026', 'aviation-fuel-supply', '2026-11'),
  point('jet fuel consumption October 2025', 'aviation-fuel-consumption', '2025-10'),
  point('days of aviation fuel stock', 'aviation-fuel-stock-days', 'latest'),
  overWith('Which month had the lowest petrol imports?', min, 'petrol-imports', {
    from: '2024-08',
    to: 'latest',
  }),
  values(
    'compare petrol imports in November 2025 and November 2026',
    at('petrol-imports', '2025-11'),
    at('petrol-imports', '2026-11'),
    less(at('petrol-imports', '2026-11'), at('petrol-imports', '2025-11')),
  ),
  none('petrol consumption in July 2024'),
  values(
    'petrol supply versus petrol consumption in November 2026',
    at('petrol-supply', '2026-11'),
    at('petrol-consumption', '2026-11'),
  ),
  point('diesel consumption in November 2026', 'diesel-consumption', '2026-11'),
  overWith('highest petrol consumption in 2026', max, 'petrol-consumption', year(2026)),
  point(
    'How much crude did refineries receive in November 2026?',
    'crude-to-refineries',
    '2026-11',
  ),
  overWith(
    'average crude received by refineries from March to November 2026',
    mean,
    'crude-to-refineries',
    { from: '2026-03', to: '2026-11' },
  ),
  point('gas supply in November 2026', 'gas-supply', '2026-11'),
  point('gas to power plants in October 2026', 'gas-to-power', '2026-10'),
  point('latest gas to gas-based industries', 'gas-to-industry', 'latest'),
  point('gas to commercial users in December 2025', 'gas-to-commercial', '2025-12'),
  values(
    'what share of gas supply went to power plants in November 2026',
    percentOf(at('gas-to-power', '2026-11'), at('gas-supply', '2026-11')),
  ),
  // Petrol, diesel and cooking gas have imports of their own and no sum.
  ['total fuel imports in November 2026', { kind: ['clarify', 'not_covered'] }],
];

const price: Case[] = [
  point('What was the Bonny Light price in October 2026?', 'price-crude', '2026-10'),
  point('crude oil price in January 2006', 'price-crude', '2006-01'),
  overWith('average crude price in 2008', mean, 'price-crude', year(2008)),
  overWith('What is the highest crude oil price since 2006?', max, 'price-crude', {
    from: '2006-01',
    to: 'latest',
  }),
  overWith('lowest crude price in 2020', min, 'price-crude', year(2020)),
  values(
    'Compare Bonny Light in October 2025 and October 2026',
    at('price-crude', '2025-10'),
    at('price-crude', '2026-10'),
    less(at('price-crude', '2026-10'), at('price-crude', '2025-10')),
  ),
  values(
    'How much has the crude price changed since January 2026?',
    less(at('price-crude', '2026-10'), at('price-crude', '2026-01')),
  ),
  notYet('crude oil price in November 2026', 'price-crude', '2026-11'),
  values('which year had the highest average crude oil price', mean('price-crude', year(2011))),
  [
    'oil price today',
    { kind: ['answer', 'not_covered'], measures: ['price-crude'], periods: 'latest' },
  ],
  ['how many months was Bonny Light above $100 in 2022?', { mentions: ['6 of the 12'] }],
  none('What was the Bonny Light price in naira in October 2026?'),
  none('Brent price in October 2026'),
  overWith('average crude oil price from 2011 to 2014', mean, 'price-crude', {
    from: '2011-01',
    to: '2014-12',
  }),
];

const flaring: Case[] = [
  point('How much gas was flared in August 2026?', 'gas-flared', '2026-08'),
  values(
    'What percentage of gas was flared in 2025?',
    percentOf(sum('gas-flared', year(2025)), sum('gas', year(2025))),
  ),
  values('flaring rate in January 2021', at('gas-flared-share', '2021-01')),
  overWith('Which month had the most flaring in 2023?', max, 'gas-flared', year(2023)),
  overWith('total gas flared in 2022', sum, 'gas-flared', year(2022)),
  values(
    'Compare flaring in 2021 with 2025',
    sum('gas-flared', year(2021)),
    sum('gas-flared', year(2025)),
  ),
  notYet('gas flared in September 2026', 'gas-flared', '2026-09'),
  values(
    'did flaring fall between 2022 and 2024?',
    sum('gas-flared', year(2022)),
    sum('gas-flared', year(2024)),
  ),
  values('gas flared per day in June 2026', {
    fn: 'perDay',
    of: at('gas-flared', '2026-06'),
    period: '2026-06',
    by: 0.001,
  }),
  none('flaring in Rivers State in 2025'),
];

const tables: Case[] = [
  said(
    'How many petroleum prospecting licences are there?',
    '# petroleum prospecting',
    'licence-counts',
    '1.5',
  ),
  said(
    'How many oil mining leases are in deep offshore waters?',
    '# oil mining leases',
    'licence-counts',
    '4.3',
  ),
  said(
    'How much gas was flared in 2021 according to satellite images?',
    '# billion cubic metres',
    'flaring-satellite',
    '1.1',
  ),
  said(
    'What share of crude oil comes from the five largest terminals?',
    '#%',
    'oil-terminal-concentration',
    '2.2',
  ),
  said('How many licences expire in 2027?', '# licences and leases', 'licences-by-expiry', '2.1'),
  said(
    'How many licences are production sharing contracts?',
    '# licences and leases',
    'licences-by-contract',
    '4.3',
  ),
  said(
    'What was the reconciled oil and condensate production for 2025?',
    '# kb/d',
    'oil-2025-reconciled',
    '12.7',
  ),
];

export const newMeasures = (facts: Facts): GoldenCase[] =>
  [...history, ...rigs, ...fuel, ...price, ...flaring, ...tables].map(
    ([question, expect, until], index) => {
      const isPublished = until && facts.measures[until.measure]?.values.has(until.period);
      const { says, ...own }: Expected = isPublished
        ? point(question, until.measure, until.period)[1]
        : expect;
      const amount = (rule: ValueRule) => {
        const value = evaluate(rule, facts);
        return value.toLocaleString('en-US', { maximumFractionDigits: value < 100 ? 4 : 2 });
      };
      return {
        id: `new-measure-${index + 1}`,
        question,
        status: 'active',
        origin: 'new',
        expect: {
          kind: 'answer',
          ...own,
          ...(says ? { mentions: [says[0].replace('#', amount(says[1]))] } : {}),
        },
      };
    },
  );
