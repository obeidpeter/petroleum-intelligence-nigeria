import assert from 'node:assert/strict';
import test from 'node:test';
import { check, describeProblem } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles } from '../../fixtures/data.ts';

const row = (id: string, amount: number): Entity.FeeRow => ({
  id,
  group: 'All',
  item: id,
  amount,
  currency: 'NGN',
  printed: `N${amount}`,
  locator: 'page 1',
});
const table: Entity.FeeTable = {
  id: 'licences',
  title: 'Licences',
  authority: 'Registry',
  source: 'registry',
  status: 'start-date-unconfirmed',
  retrievedOn: '2025-04-02',
  rows: [
    row('small', 100),
    row('small-processing', 10),
    row('large-fee', 200),
    row('large-service-charge', 20),
  ],
};
const paidWith = (row: string) => ({ table: 'licences', row });
const option = (id: string) => ({ choice: 'size', option: id });
const paid = (id: string, fee: string, size: string): Entity.Route['costs'][number] => ({
  id,
  label: id,
  basis: 'statutory',
  fee: paidWith(fee),
  when: option(size),
});

/** The problems of a shop with a small and a large licence, after a change. */
function problemsAfter(edit: (route: Required<Entity.Route>) => unknown = () => {}): string[] {
  const files = makeFiles();
  files['fees/licences.json'] = structuredClone(table);
  change<Entity.Source>(files, 'sources/registry.json', (source) => {
    source.terms.policy = 'aggregates';
  });
  change<Entity.Route>(files, 'routes/shop.json', (route) => {
    delete route.startup;
    delete route.workingCapital;
    delete route.workingCapitalBasis;
    route.choices = [
      {
        id: 'size',
        label: 'Size of the shop',
        pick: 'one',
        options: [
          { id: 'small', label: 'Small' },
          { id: 'large', label: 'Large' },
        ],
        start: ['small'],
      },
    ];
    route.costs = [
      paid('small-licence', 'small', 'small'),
      paid('small-licence-processing', 'small-processing', 'small'),
      paid('large-licence', 'large-fee', 'large'),
      paid('large-licence-charge', 'large-service-charge', 'large'),
      { id: 'rent', label: 'Rent', basis: 'quote', note: 'Ask owners.' },
    ];
    const [permit] = route.permits;
    assert.ok(permit);
    route.permits = [
      { ...permit, fees: [paidWith('small'), paidWith('large-fee')] },
      { ...permit, id: 'audit', order: 2, fee: paidWith('large-fee'), when: [option('large')] },
      { ...permit, id: 'visit', order: 3, when: [option('large')] },
    ];
    edit(route as Required<Entity.Route>);
  });
  return check(files).problems.map(describeProblem);
}

test('a route with choices passes', () => {
  assert.deepEqual(problemsAfter(), []);
});

test('several options may apply, or none', () => {
  for (const start of [[], ['small'], ['small', 'large']])
    assert.deepEqual(
      problemsAfter(({ choices, permits }) => {
        Object.assign(choices[0]!, { pick: 'any', start });
        permits[0]!.when = [option('small'), option('large')];
      }),
      [],
    );
});

test('a cost can stand at a step that does not name its fee', () => {
  assert.deepEqual(
    problemsAfter(({ costs }) => {
      costs[4]!.step = 'registration';
      costs[2]!.step = 'visit';
    }),
    [],
  );
});

const payment: NonNullable<Entity.Route['unconfirmed']>[number] = {
  id: 'fund',
  name: 'fund',
  authority: 'Registry',
  yearly: { currency: 'NGN', low: 1, high: 2 },
  note: 'For a full year.',
  link: 'glossary/mmscf',
  cites: [{ source: 'registry' }],
};

test('a payment that nobody has confirmed can belong to an option', () => {
  for (const own of [{}, { when: [option('large')] }])
    assert.deepEqual(
      problemsAfter((route) => (route.unconfirmed = [{ ...payment, ...own }])),
      [],
    );
});

const faults: [name: string, edit: (route: Required<Entity.Route>) => unknown, problem: RegExp][] =
  [
    [
      'a cost of an option in a total',
      (route) => {
        route.startup = { low: 1, high: 2 };
        const when = { choice: 'size', option: 'small' };
        route.costs.push({
          id: 'shelf',
          label: 'Shelf',
          basis: 'assumption',
          low: 1,
          high: 2,
          when,
        });
      },
      /costs\[\d+\]\.when: a cost that the total counts applies to everyone/,
    ],
    [
      'an option without a cost',
      ({ choices }) => choices[0]!.options.push({ id: 'huge', label: 'Huge' }),
      /choices\[0\]\.options\[2\]: no cost belongs to "huge"/,
    ],
    [
      'two starts for one option',
      ({ choices }) => (choices[0]!.start = ['small', 'large']),
      /choices\[0\]\.start: one option applies, so it needs one option, not 2/,
    ],
    [
      'no start for one option',
      ({ choices }) => (choices[0]!.start = []),
      /choices\[0\]\.start: one option applies, so it needs one option, not 0/,
    ],
    [
      'a start that is no option',
      ({ choices }) => (choices[0]!.start = ['huge']),
      /choices\[0\]\.start\[0\]: there is no option "huge"/,
    ],
    [
      'two choices with one id',
      ({ choices }) => choices.push(choices[0]!),
      /choices\[1\]\.id: "size" is used twice/,
    ],
    [
      'two options with one id',
      ({ choices }) => choices[0]!.options.push({ id: 'small', label: 'Smaller' }),
      /choices\[0\]\.options\[2\]\.id: "small" is used twice/,
    ],
    [
      'a cost of no choice',
      ({ costs }) => (costs[4]!.when = { choice: 'place', option: 'small' }),
      /costs\[4\]\.when\.choice: there is no choice "place"/,
    ],
    [
      'a cost of no option',
      ({ costs }) => (costs[4]!.when = { choice: 'size', option: 'huge' }),
      /costs\[4\]\.when\.option: "size" has no option "huge"/,
    ],
    [
      'a cost at no step',
      ({ costs }) => (costs[4]!.step = 'visa'),
      /costs\[4\]\.step: there is no permit "visa"/,
    ],
    [
      'a cost for everyone at a step for some',
      ({ costs }) => (costs[4]!.step = 'visit'),
      /costs\[4\]\.step: "visit" does not belong to every option/,
    ],
    [
      'an optional cost without a note',
      ({ costs }) => (costs[0]!.optional = true),
      /costs\[0\]\.note: an optional cost needs a note that says when/,
    ],
    [
      'a fee without its processing charge',
      ({ costs }) => costs.splice(1, 1),
      /costs\[0\]\.fee: "small-processing" is paid with this fee/,
    ],
    [
      'a processing charge of another option',
      ({ costs }) => (costs[1]!.when = { choice: 'size', option: 'large' }),
      /costs\[1\]\.fee: "small" is paid with this fee/,
    ],
    [
      'a service charge that always applies',
      ({ costs }) => delete costs[3]!.when,
      /costs\[2\]\.fee: "large-service-charge" is paid with this fee/,
    ],
    [
      'a step of no option',
      ({ permits }) => (permits[2]!.when = [option('huge')]),
      /permits\[2\]\.when\[0\]\.option: "size" has no option "huge"/,
    ],
    [
      'an unconfirmed payment of no option',
      (route) => (route.unconfirmed = [{ ...payment, when: [option('huge')] }]),
      /unconfirmed\[0\]\.when\[0\]\.option: "size" has no option "huge"/,
    ],
    [
      'an unconfirmed payment with its amounts the wrong way round',
      (route) =>
        (route.unconfirmed = [{ ...payment, yearly: { currency: 'NGN', low: 3, high: 2 } }]),
      /unconfirmed\[0\]\.yearly: the low amount is above the high amount/,
    ],
    [
      'an unconfirmed payment without its source',
      (route) => (route.unconfirmed = [{ ...payment, cites: [{ source: 'nope' }] }]),
      /unconfirmed\[0\]\.cites\[0\]\.source: unknown source "nope"/,
    ],
    [
      'an unconfirmed payment that leads nowhere',
      (route) => (route.unconfirmed = [{ ...payment, link: 'glossary/nope' }]),
      /unconfirmed\[0\]\.link: "glossary\/nope" leads nowhere/,
    ],
    [
      'an option that a step names twice',
      ({ permits }) => permits[2]!.when!.push(option('large')),
      /permits\[2\]\.when\[1\]: "size\/large" is named twice/,
    ],
    [
      'a step for everyone with a fee for some',
      ({ permits }) => delete permits[1]!.when,
      /permits\[1\]\.when: its fees belong to size\/large, so the step does too/,
    ],
    [
      'a step for some with fees for everyone',
      ({ permits }) => (permits[0]!.when = [option('small')]),
      /permits\[0\]\.when: its fees belong to every option, so the step does too/,
    ],
  ];

for (const [name, edit, problem] of faults)
  test(`${name} is refused`, () => {
    const problems = problemsAfter(edit);
    assert.ok(
      problems.some((item) => problem.test(item)),
      `Found: ${problems.join('; ') || 'nothing'}`,
    );
  });
