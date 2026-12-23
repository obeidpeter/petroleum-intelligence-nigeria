import assert from 'node:assert/strict';
import test from 'node:test';
import { addUp, costAmount, costRange, routeCosts } from '../../../src/shared/costs.ts';
import type { Entity } from '../../../src/shared/types.ts';

const row = (id: string, amount: number | null, currency: 'NGN' | 'USD'): Entity.FeeRow => ({
  id,
  group: 'All',
  item: id,
  amount,
  currency,
  printed: 'As printed',
  locator: 'page 1',
});
const fees: Entity.FeeTable[] = [
  {
    id: 'fees',
    title: 'Fees',
    authority: 'Registry',
    source: 'registry',
    status: 'start-date-unconfirmed',
    retrievedOn: '2025-04-02',
    rows: [row('naira', 5000, 'NGN'), row('dollars', 100, 'USD'), row('tiers', null, 'NGN')],
  },
];
const statutory = (id: string, quantity?: number) =>
  costRange(
    {
      id: 'cost',
      label: 'Cost',
      basis: 'statutory',
      fee: { table: 'fees', row: id, ...(quantity ? { quantity } : {}) },
    },
    fees,
  );

test('a cost has its own amounts or those of its fee row', () => {
  const cost = { id: 'cost', label: 'Cost' };
  assert.deepEqual(costRange({ ...cost, basis: 'assumption', low: 1, high: 2 }, fees), {
    low: 1,
    high: 2,
  });
  assert.deepEqual(statutory('naira'), { low: 5000, high: 5000 });
  assert.deepEqual(statutory('naira', 3), { low: 15_000, high: 15_000 });
  assert.equal(costRange({ ...cost, basis: 'quote' }, fees), undefined);
});

test('a fee in dollars, in tiers or in no table has no amount in naira', () => {
  for (const id of ['dollars', 'tiers', 'nope']) assert.equal(statutory(id), undefined);
});

const paid = (id: string, extra: Partial<Entity.Route['costs'][number]> = {}) => ({
  id,
  label: id,
  basis: 'statutory' as const,
  fee: { table: 'fees', row: id },
  ...extra,
});
const route: Entity.Route = {
  id: 'shop',
  name: 'Shop',
  aliases: [],
  tier: 'Lower capital',
  promise: 'A shop.',
  sector: 'Downstream',
  atlasTarget: 'all',
  choices: [
    {
      id: 'class',
      label: 'Licence class',
      pick: 'one',
      options: [
        { id: 'local', label: 'Local' },
        { id: 'import', label: 'Import' },
      ],
      start: ['local'],
    },
    {
      id: 'extras',
      label: 'Later steps',
      pick: 'any',
      options: [{ id: 'blending', label: 'Blending' }],
      start: [],
    },
  ],
  costs: [
    { id: 'rent', label: 'Rent', basis: 'assumption', low: 100, high: 300 },
    paid('naira', { when: { choice: 'class', option: 'local' } }),
    paid('dollars', { when: { choice: 'class', option: 'import' } }),
    paid('tiers', { when: { choice: 'extras', option: 'blending' } }),
    { id: 'check', label: 'Check', basis: 'assumption', low: 7, high: 7, optional: true },
    { id: 'tools', label: 'Tools', basis: 'quote', note: 'Ask suppliers.' },
  ],
  costNote: 'Test note.',
  steps: [],
  permits: [],
  sources: ['registry'],
  reviewedOn: '2025-04-01',
};
const ids = (lines: { cost: { id: string } }[]) => lines.map(({ cost }) => cost.id);

test('a route begins with the first options of its choices', () => {
  const { included, optional, withoutAmount, totals } = routeCosts(route, fees);
  assert.deepEqual(ids(included), ['rent', 'naira', 'tools']);
  assert.deepEqual(ids(optional), ['check']);
  assert.deepEqual(ids(withoutAmount), ['tools']);
  assert.deepEqual(totals, [{ currency: 'NGN', low: 5100, high: 5300 }]);
});

test('naira and dollars have totals of their own', () => {
  const { totals, withoutAmount } = routeCosts(route, fees, {
    class: ['local', 'import'],
    extras: ['blending'],
  });
  assert.deepEqual(totals, [
    { currency: 'NGN', low: 5100, high: 5300 },
    { currency: 'USD', low: 100, high: 100 },
  ]);
  assert.deepEqual(ids(withoutAmount), ['tiers', 'tools']);
});

test('a choice without options leaves out its costs', () => {
  const { included } = routeCosts(route, fees, { class: [] });
  assert.deepEqual(ids(included), ['rent', 'tools']);
});

test('the optional costs can be added up as well', () => {
  assert.deepEqual(addUp(routeCosts(route, fees).optional), [{ currency: 'NGN', low: 7, high: 7 }]);
  assert.deepEqual(addUp([]), []);
});

test('a fee in dollars keeps its currency', () => {
  assert.deepEqual(costAmount(paid('dollars'), fees), { currency: 'USD', low: 100, high: 100 });
});
