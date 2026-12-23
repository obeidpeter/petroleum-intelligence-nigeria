import assert from 'node:assert/strict';
import test from 'node:test';
import { costRange } from '../../../src/shared/costs.ts';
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
