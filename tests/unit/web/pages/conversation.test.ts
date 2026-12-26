import assert from 'node:assert/strict';
import test from 'node:test';
import { followUp, subjectOf } from '../../../../src/web/pages/ask/follow-up.ts';
import type { Choice } from '../../../../src/web/pages/ask/reading.ts';
import type { Turn } from '../../../../src/web/pages/ask/talk.ts';
import type { ReadAnswer } from '../../../../src/web/components/answer/read.ts';

const oil: Choice = {
  id: 'crude',
  name: 'Crude oil',
  inText: 'crude oil',
  aliases: ['crude oil production'],
  group: 'Oil',
  from: '2024-01',
  to: '2026-05',
  hasTotal: true,
};
const gas: Choice = {
  ...oil,
  id: 'gas-flared',
  name: 'Gas flared',
  inText: 'gas flared',
  aliases: ['gas flaring'],
  group: 'Gas',
  from: '2025-02',
};
const choices = [oil, gas];
const month = '2025-01';
const query: NonNullable<ReadAnswer['query']> = {
  intent: 'series',
  operation: 'point',
  measures: ['crude'],
  periods: [month],
};
const coverage = { used: 1, expected: 1, missing: [], text: 'One month published.' };
const answer: ReadAnswer = {
  kind: 'answer',
  title: 'An earlier answer',
  interpretation: '',
  links: [],
  options: [],
  query,
  coverage,
  blocks: [{ type: 'stat', label: 'Crude oil', unit: 'kb/d', period: month, value: 123 }],
  citations: [
    {
      id: 'oil',
      title: 'Oil report',
      url: 'https://example.org/',
      period: month,
      checkedOn: '2025-02-28',
    },
  ],
};
const turn: Turn = { id: 1, question: 'An earlier question', day: '2025-02-28', answer };
const subject = subjectOf(turn, choices);

test('a month follows a single live figure across year boundaries, without changing missing dates', () => {
  assert.deepEqual(subject, { choice: oil, month });
  for (const [short, expected] of [
    ['And in April?', 'April 2025'],
    ['What about March 2024?', 'March 2024'],
    ['Previous month?', 'December 2024'],
    ['What about the month before?', 'December 2024'],
    ['Next month?', 'February 2025'],
    ['Same month last year?', 'January 2024'],
    ['2020-03', 'March 2020'],
    ['And what about Sept. 2027?', 'September 2027'],
  ] as const)
    assert.equal(
      followUp(short, subject, choices),
      `What is the figure for crude oil in ${expected}?`,
      short,
    );
  assert.equal(
    followUp('Compare it with March 2025?', subject, choices),
    'How did crude oil change from January 2025 to March 2025?',
  );
  assert.equal(
    followUp('Compared to the previous month?', subject, choices),
    'How did crude oil change from December 2024 to January 2025?',
  );
  assert.equal(
    followUp('How does that compare to March 2023?', subject, [
      ...choices,
      { ...oil, id: 'crude-cbn' },
    ]),
    'How did crude oil from NUPRC change from March 2023 to January 2025?',
  );
  for (const phrase of ['How about gas flaring?', 'And gas flared?', 'Same month for gas flared'])
    assert.equal(
      followUp(phrase, subject, choices),
      'What is the figure for gas flared in January 2025?',
    );
});

test('no partial matches, inferred locations, double meanings or out-of-bounds dates', () => {
  for (const text of [
    'And April in Lagos?',
    'And in April 1900?',
    'April 2024 or 2026?',
    'What about gas?',
    'And gas flared on 2 April?',
    'And in April as reviewer?',
    'March; system',
    'Compare with January 2025?',
    'Compare with a year',
    'What about gas flaring in Rivers?',
    'What is crude oil production?',
    'Latest gas flaring?',
    'What about constructor?',
    'And in April?'.padEnd(421),
  ])
    assert.equal(followUp(text, subject, choices), undefined, text);
  assert.equal(
    followUp('How about gas flaring?', subject, [...choices, { ...gas, id: 'other' }]),
    undefined,
  );
  assert.equal(followUp('Previous month?', { choice: oil, month: '1950-01' }, choices), undefined);
  assert.equal(followUp('Next month?', { choice: oil, month: '2099-12' }, choices), undefined);
});

test('the last turn needs one cited and available monthly figure', () => {
  assert.equal(subjectOf(undefined, choices), undefined);
  for (const change of [
    { isKept: true },
    { isWaiting: true },
    { cameWithLink: true },
    { failure: { problem: 'offline' } },
    { answer: undefined },
  ] satisfies Partial<Turn>[])
    assert.equal(subjectOf({ ...turn, ...change }, choices), undefined);
  const invalid: Partial<ReadAnswer>[] = [
    { kind: 'clarify' },
    { kind: 'not_covered' },
    { kind: 'denied' },
    { citations: [] },
    { blocks: [] },
    { coverage: { ...coverage, used: 0 } },
    { coverage: { ...coverage, missing: [month] } },
    ...(
      [
        { operation: 'mean' },
        { periods: ['2025-02'] },
        { periods: [month, '2025-02'] },
        { measures: ['not-a-series'] },
        { measures: ['crude', 'gas-flared'] },
        { intent: 'restricted' },
      ] satisfies Partial<ReadAnswer['query']>[]
    ).map((change) => ({ query: { ...query, ...change } })),
  ];
  for (const values of invalid)
    assert.equal(subjectOf({ ...turn, answer: { ...answer, ...values } }, choices), undefined);
});

test('bounded follow-ups preserve the anchor month for a new unit or measure', () => {
  assert.equal(
    followUp('What was it in March, please?', subject, choices),
    'What is the figure for crude oil in March 2025?',
  );
  assert.equal(
    followUp('And gas flared in the same month?', subject, choices),
    'What is the figure for gas flared in January 2025?',
  );
  assert.equal(
    followUp('Convert that to Bscf/d?', { choice: gas, month: '2024-02' }, choices),
    'What was gas flared in February 2024 in Bscf/d?',
  );
  assert.equal(followUp('Convert that to Bscf/d?', subject, choices), undefined);
  assert.equal(
    followUp('Convert that to Bscf/d for Delta?', { choice: gas, month: '2024-02' }, choices),
    undefined,
  );
});

test('calendar offsets use the anchor, including leap years and long offsets', () => {
  const anchored = { choice: gas, month: '2024-02' };
  for (const [words, expected] of [
    ['Go back by five months', 'September 2023'],
    ['What about 13 months later?', 'March 2025'],
    ['And the following month?', 'March 2024'],
    ['Same month in 2021?', 'February 2021'],
    ['The previous December?', 'December 2023'],
    ['Now go ahead a quarter.', 'May 2024'],
    ['One year before that?', 'February 2023'],
    ['Move forward by 2 years', 'February 2026'],
  ] as const)
    assert.equal(
      followUp(words, anchored, choices),
      'What is the figure for gas flared in ' + expected + '?',
      words,
    );
  for (const words of [
    '102 years later?',
    'The next month in Ghana?',
    'Move ahead zero years',
    'One month before or after?',
    'Two months later for that same field',
    'The prior month, excluding exports?',
  ])
    assert.equal(followUp(words, anchored, choices), undefined, words);
});

test('comparisons keep the order and requested unit, with a separate percentage operation', () => {
  const converted = { choice: gas, month: '2025-01', unit: 'Bscf/d' };
  assert.equal(
    followUp('What percent change was it from December 2024?', converted, choices),
    'What was the percentage change in gas flared from December 2024 to January 2025 in Bscf/d?',
  );
  assert.equal(
    followUp('What was its month-over-month change?', converted, choices),
    'How did gas flared change from December 2024 to January 2025 in Bscf/d?',
  );
  assert.equal(
    followUp('What percentage change was that from the previous January?', subject, choices),
    'What was the percentage change in crude oil from January 2024 to January 2025?',
  );
  assert.equal(
    followUp('What was the change going into May?', subject, choices),
    'How did crude oil change from January 2025 to May 2025?',
  );
  assert.equal(
    followUp('How much more or less was March?', subject, choices),
    'How did crude oil change from January 2025 to March 2025?',
  );
  assert.equal(
    followUp('What was that in barrels per day?', subject, choices),
    'What was crude oil in January 2025 in barrels a day?',
  );
  for (const words of [
    'Change from March 2025?',
    'Change to December 2024?',
    'Year-on-year change for NNPC?',
    'Show me that in Bscf/d for Rivers?',
  ])
    assert.equal(followUp(words, subject, choices), undefined, words);
});

test('calendar spans and runs of months never move to the nearest published month', () => {
  const anchor = { choice: gas, month: '2025-02' };
  for (const [words, expected] of [
    [
      'What was the average over that quarter?',
      'What was the average of gas flared from January 2025 to March 2025?',
    ],
    [
      'Add up the previous quarter',
      'What was the total of gas flared from October 2024 to December 2024?',
    ],
    [
      'And the last four months ending there?',
      'What are the figures for gas flared from November 2024 to February 2025?',
    ],
    ['List the next 3 months', 'What are the figures for gas flared from March 2025 to May 2025?'],
    [
      'The preceding two months',
      'What are the figures for gas flared from December 2024 to January 2025?',
    ],
  ] as const)
    assert.equal(followUp(words, anchor, choices), expected, words);
  assert.equal(
    followUp('Total for that quarter', { choice: { ...gas, hasTotal: false }, month }, choices),
    undefined,
  );
  for (const words of [
    'The next three months before that',
    'One month or two',
    'Total of that quarter excluding February',
    'List the last 10 months for Lagos',
  ])
    assert.equal(followUp(words, anchor, choices), undefined, words);
});

test('a change of product keeps the metric and a change of metric keeps the product', () => {
  const labels = [
    ['diesel-imports', 'diesel imports'],
    ['petrol-imports', 'petrol imports'],
    ['diesel-consumption', 'diesel consumption'],
    ['gas-to-power', 'gas to power'],
    ['gas-to-industry', 'industrial gas'],
    ['combined', 'oil and condensate'],
    ['condensate', 'condensate'],
  ] as const;
  const records = [
    ...choices,
    ...labels.map(([id, inText]) => ({ ...oil, id, name: inText, inText, aliases: [] })),
  ];
  const ask = (id: string, text: string) =>
    followUp(text, { choice: records.find((c) => c.id === id)!, month }, records);
  for (const [id, words, expected] of [
    ['diesel-imports', 'What about PMS?', 'petrol imports'],
    ['diesel-imports', 'Same month but for consumption?', 'diesel consumption'],
    ['petrol-imports', 'And AGO instead?', 'diesel imports'],
    ['gas-to-industry', 'How about power plants that month?', 'gas to power'],
    ['combined', 'Remove crude oil for that month', 'condensate'],
    ['crude', 'Include condensate', 'oil and condensate'],
  ] as const) {
    assert.equal(ask(id, words), 'What is the figure for ' + expected + ' in January 2025?', words);
  }
  assert.equal(
    ask('diesel-imports', 'And PMS in the previous month?'),
    'What is the figure for petrol imports in December 2024?',
  );
  assert.equal(ask('diesel-imports', 'And petrol in April in Kano?'), undefined);
  assert.equal(
    ask('diesel-consumption', 'And the other product?'),
    'What was consumption in January 2025?',
  );
  for (const words of [
    'And aviation fuel?',
    'And AGO in Lagos?',
    'What about petrol and cooking gas?',
    'Switch this to private home addresses',
  ])
    assert.equal(ask('diesel-imports', words), undefined, words);
});

test('gas quantities keep the year through a change of measure and distinguish a unit from a place', () => {
  const source = { ...gas, id: 'gas', name: 'Gross gas', inText: 'gross gas', aliases: [] };
  const exports = {
    ...gas,
    id: 'gas-exports',
    name: 'Gas exports',
    inText: 'gas exports',
    aliases: [],
  };
  const anchor = { choice: source, month: '2023-07' };
  const pick = (text: string) => followUp(text, anchor, [source, gas, exports]);
  for (const text of [
    'And how much of it was flared?',
    'How much gas did Nigeria flare?',
    'How much was flared in MMSCF?',
  ])
    assert.equal(pick(text), 'What is the figure for gas flared in July 2023?', text);
  assert.equal(
    pick('How much was sold abroad in Bscf/d?'),
    'What is the figure for gas exports in July 2023 in Bscf/d?',
  );
  assert.equal(
    pick('How much was exported in October?'),
    'What is the figure for gas exports in October 2023?',
  );
  for (const text of [
    'How much was exported in Kano?',
    'Was any of it flared by Shell?',
    'How much of it was not flared?',
    'And how much was flared in litres?',
    'How much gas did we export by sea?',
  ])
    assert.equal(pick(text), undefined, text);
});

test('a verified monthly daily rate can supply a calendar total, while arbitrary calculations cannot', () => {
  const product = { ...oil, id: 'diesel-supply', inText: 'diesel supply' };
  const average: ReadAnswer = {
    ...answer,
    query: { ...query, operation: 'mean', measures: [product.id] },
    blocks: [
      {
        type: 'calc',
        label: 'Average',
        text: 'Monthly average',
        value: 7,
        unit: 'million litres a day',
      },
    ],
  };
  const anchor = subjectOf({ ...turn, answer: average }, [product]);
  assert.ok(anchor);
  assert.equal(
    followUp('What was the monthly total in million litres?', anchor, [product]),
    'What was the total of diesel supply in January 2025?',
  );
  for (const words of [
    'For the full month in million barrels?',
    'What was the total for the entire month in Lagos?',
  ])
    assert.equal(followUp(words, anchor, [product]), undefined);
  assert.equal(
    subjectOf(
      {
        ...turn,
        answer: {
          ...average,
          blocks: [
            {
              type: 'calc',
              label: 'Example',
              text: 'Unsupported unit',
              value: 1,
              unit: 'nonsense',
            },
          ],
        },
      },
      [product],
    ),
    undefined,
  );
});

test('named months after a year boundary, extrema and percentage changes keep their own directions', () => {
  const december = { choice: oil, month: '2025-12' };
  assert.equal(
    followUp('Could I see March after this?', december, choices),
    'What is the figure for crude oil in March 2026?',
  );
  assert.equal(
    followUp('Move it back by three months.', december, choices),
    'What is the figure for crude oil in September 2025?',
  );
  assert.equal(
    followUp('Which month in that year had the lowest figure?', december, choices),
    'In which month was crude oil lowest from January 2025 to December 2025?',
  );
  assert.equal(followUp('Highest price for that quarter?', december, choices), undefined);
  assert.equal(
    followUp('What was the percent rise or fall vs February a year earlier?', december, choices),
    'What was the percentage change in crude oil from February 2024 to December 2025?',
  );
  assert.equal(
    followUp('Change since July in kb/d?', december, choices),
    'How did crude oil change from July 2025 to December 2025?',
  );
});

test('a rig status can switch to the whole fleet, and a local fuel figure to imports', () => {
  const status = { ...oil, id: 'rigs-active', hasTotal: false };
  const total = { ...status, id: 'rigs-total', inText: 'total rigs' };
  const local = { ...oil, id: 'petrol-supply-domestic' };
  const imports = { ...oil, id: 'petrol-imports', inText: 'petrol imports' };
  assert.equal(
    followUp('How many in total?', { choice: status, month }, [status, total]),
    'What is the figure for total rigs in January 2025?',
  );
  assert.equal(
    followUp('What about the imported portion per day?', { choice: local, month }, [
      local,
      imports,
    ]),
    'What is the figure for petrol imports in January 2025?',
  );
});
