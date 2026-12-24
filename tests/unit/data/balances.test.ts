import assert from 'node:assert/strict';
import test from 'node:test';
import { siteData } from '../../../src/data/dataset.ts';
import { check, describeProblem, validate, type DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { addReleases, change, makeFiles } from '../../fixtures/data.ts';

const problemsOf = (files: DataFiles) => check(files).problems.map(describeProblem);

/** Exports of 150, 170 and 170, so that domestic sales and exports add up to the gas of a month. */
function withBalance(edit?: (balance: Entity.Balance, exports: Entity.Series) => unknown) {
  const files = makeFiles();
  const domestic = structuredClone(files['series/domestic.json']) as Entity.Series;
  delete domestic.partOf;
  const values = [150, 170, 170];
  const exports: Entity.Series = {
    ...domestic,
    id: 'gas-exports',
    name: 'Exported gas',
    shortName: 'Exported gas',
    display: { ...domestic.display, order: 5 },
    observations: domestic.observations.map((row, index) => ({ ...row, value: values[index]! })),
  };
  const balance: Entity.Balance = {
    id: 'gas-use',
    title: 'Domestic sales and exports make up the gas',
    total: 'gas',
    parts: ['domestic', 'gas-exports'],
    tolerance: { absolute: 0.5 },
    exceptions: [],
  };
  edit?.(balance, exports);
  files['series/gas-exports.json'] = exports;
  files['balances/gas-use.json'] = balance;
  return addReleases(files);
}
const figure = (series: Entity.Series, index: number) => series.observations[index]!;

test('parts that add up within the tolerance pass', () => {
  assert.deepEqual(problemsOf(withBalance()), []);
  assert.deepEqual(problemsOf(withBalance((_, exports) => (figure(exports, 0).value = 150.5))), []);
  // 0.1 + 0.2 is not exactly 0.3 in binary, and that is not a difference between figures.
  const decimals = withBalance((balance) => (balance.tolerance = { absolute: 0 }));
  for (const [path, value] of [
    ['series/gas.json', 0.3],
    ['series/domestic.json', 0.1],
    ['series/gas-exports.json', 0.2],
  ] as const)
    change<Entity.Series>(decimals, path, ({ observations }) => {
      observations.splice(1);
      observations[0]!.value = value;
    });
  assert.deepEqual(problemsOf(decimals), []);
});

test('the figures for whole years have to add up as well', () => {
  const withYears = (total: number, exports: number) => {
    const files = withBalance((_, own) => {
      own.annual = [{ year: 2025, value: exports, source: 'gas', locator: 'Table 1' }];
    });
    for (const [path, value] of [
      ['series/gas.json', total],
      ['series/domestic.json', 500],
    ] as const)
      change<Entity.Series>(files, path, (series) => {
        series.annual = [{ year: 2025, value, source: 'gas', locator: 'Table 1' }];
      });
    return problemsOf(files);
  };
  assert.deepEqual(withYears(2500, 2000), []);
  // Tables of one report differ a little.
  assert.deepEqual(withYears(2500.2, 2000), []);
  assert.deepEqual(withYears(2500, 2010), [
    'balances/gas-use.json, 2025: the parts of the whole year add up to 2510, not to gas (2500); correct "annual" of one of them',
  ]);
});

test('a month that does not add up is a problem, unless the balance lists it with a note', () => {
  const wrong = (balance: Entity.Balance, exports: Entity.Series) => {
    figure(exports, 1).value = 171;
    balance.tolerance = { absolute: 0.5, relative: 0.001 };
  };
  assert.deepEqual(problemsOf(withBalance(wrong)), [
    'balances/gas-use.json, 2025-02: the parts add up to 211, not to gas (210); correct a figure, or list the month as an exception with a note',
  ]);
  const listed = withBalance((balance, exports) => {
    wrong(balance, exports);
    balance.exceptions = [{ period: '2025-02', note: 'The publisher counts a sale twice.' }];
  });
  assert.deepEqual(problemsOf(listed), []);
  // A tolerance of 1% allows a difference of 2.1.
  const wide = withBalance((balance, exports) => {
    wrong(balance, exports);
    balance.tolerance = { absolute: 0.5, relative: 0.01 };
  });
  assert.deepEqual(problemsOf(wide), []);
});

test('a month without one of the figures is not checked', () => {
  const absent = (exports: Entity.Series, index: number) =>
    Object.assign(figure(exports, index), { value: null, status: 'missing' });
  assert.deepEqual(problemsOf(withBalance((_, exports) => absent(exports, 1))), []);
  assert.deepEqual(problemsOf(withBalance((_, exports) => exports.observations.pop())), []);
});

const faults: [
  name: string,
  edit: (balance: Entity.Balance, exports: Entity.Series) => unknown,
  problem: string,
][] = [
  [
    'an exception for a month that adds up',
    (balance) => (balance.exceptions = [{ period: '2025-01', note: 'Old.' }]),
    'exceptions[0]: the figures for 2025-01 add up; remove this entry',
  ],
  [
    'an exception for a month that is not checked',
    (balance) => (balance.exceptions = [{ period: '2024-01', note: 'Old.' }]),
    'exceptions[0]: 2024-01 is not checked, because a figure is absent',
  ],
  [
    'an unknown series',
    (balance) => (balance.parts[0] = 'sales'),
    'parts[0]: unknown series "sales"',
  ],
  [
    'a total among its parts',
    (balance) => balance.parts.push('gas'),
    'parts[2]: "gas" is named twice in this balance',
  ],
  [
    'another unit',
    (_, exports) => {
      Object.assign(exports, { unit: 'kb/d', quantity: 'rate' });
      exports.display = { unit: 'm b/d', divisor: 1000, digits: 3, order: 5 };
    },
    'parts: "gas-exports" is in kb/d, and gas is in MMSCF',
  ],
  [
    'months that never meet',
    (_, exports) =>
      exports.observations.splice(0, 3, { period: '2024-01', value: 1, status: 'reported' }),
    'parts: no month has a figure for the total and for every part',
  ],
  ['no limit', (balance) => (balance.tolerance = {}), 'tolerance: gives no limit'],
];
for (const [name, edit, problem] of faults)
  test(`a balance with ${name} is a problem`, () =>
    assert.deepEqual(problemsOf(withBalance(edit)), [`balances/gas-use.json, ${problem}`]));

const entry = (id: string, date: string): Entity.Change => ({
  id,
  date,
  kind: 'data',
  title: 'New figures',
  text: 'Gas for March.',
  links: ['map/alpha'],
});

test('changes come newest first', () => {
  const files = makeFiles();
  for (const change of [
    entry('2025-04-01-gas', '2025-04-01'),
    entry('2025-04-02-map', '2025-04-02'),
    entry('2024-12-30-oil', '2024-12-30'),
  ])
    files[`changes/${change.id}.json`] = change;
  assert.deepEqual(
    siteData(validate(files)).changes.map(({ id }) => id),
    ['2025-04-02-map', '2025-04-01-gas', '2024-12-30-oil'],
  );
});

test('a change needs its date in its name and links that lead somewhere', () => {
  const files = makeFiles();
  files['changes/2025-04-01-gas.json'] = {
    ...entry('2025-04-01-gas', '2025-04-02'),
    links: ['map/beta'],
  };
  assert.deepEqual(problemsOf(files), [
    'changes/2025-04-01-gas.json, id: does not start with the date of the change',
  ]);
  files['changes/2025-04-01-gas.json'] = {
    ...entry('2025-04-01-gas', '2025-04-01'),
    links: ['map/beta'],
  };
  assert.match(problemsOf(files).join('\n'), /changes\/2025-04-01-gas\.json, links\[0\]: .*beta/);
});

const problemsWith = (edit: (series: Entity.Series) => unknown) => {
  const files = makeFiles();
  change(files, 'series/gas.json', edit);
  return problemsOf(files);
};

test('a series without a single figure is a problem', () => {
  assert.deepEqual(
    problemsWith((series) => (series.observations = [])),
    ['series/gas.json, observations: no month has a figure; add the series once one is published'],
  );
});

test('a small change needs no note, however large it is as a percentage', () => {
  const values = (values: number[], smallChange?: number) => (series: Entity.Series) => {
    delete series.smallChange;
    if (smallChange) series.smallChange = smallChange;
    series.observations.forEach((row, index) => (row.value = values[index]!));
  };
  const large = /2025-03: 260 differs by more than 40% from the figure before it \(180\)/;
  assert.match(problemsWith(values([180, 180, 260])).join(), large);
  assert.deepEqual(problemsWith(values([180, 180, 260], 80)), []);
  assert.match(problemsWith(values([180, 180, 260], 79)).join(), large);
});
