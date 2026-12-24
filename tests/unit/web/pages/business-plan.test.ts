// The calculation behind the pages of the businesses, for every way to answer the choices of every
// route: no amount is missing, no fee is counted twice, and no condition is lost.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../../scripts/lib/bundle.ts';
import { loadData } from '../../../../src/data/load.ts';
import { addUp, findFee, partnerOf, startOptions } from '../../../../src/shared/costs.ts';
import {
  assumptionsOf,
  planOf,
  type Line,
  type Plan,
  type Route,
} from '../../../../src/web/pages/business/plan.ts';
import { everyPick } from './picks.ts';

const { routes, fees } = await loadData(join(root, 'data'));

/** Runs a check for every route and every way to answer its choices. */
function forEveryPlan(check: (plan: Plan, route: Route, where: string) => void) {
  for (const route of routes)
    for (const picked of everyPick(route))
      check(planOf(route, fees, picked), route, `${route.id} ${JSON.stringify(picked)}`);
}

const nameOf = ({ table, row }: { table: string; row: string }) => `${table}/${row}`;
const feesOf = (lines: readonly Line[]) => lines.flatMap(({ fee }) => (fee ? nameOf(fee) : []));
const isOnce = (names: readonly string[], where: string) =>
  assert.equal(new Set(names).size, names.length, where);

test('every cost of a route stands in one group, and only when its condition holds', () => {
  for (const route of routes)
    for (const picked of everyPick(route)) {
      const { law, optional, quotes, estimates } = planOf(route, fees, picked);
      const where = `${route.id} ${JSON.stringify(picked)}`;
      const lines = [...law, ...optional, ...quotes, ...estimates];
      const shown = lines.map(({ id }) => id);
      isOnce(shown, where);
      const wanted = route.costs
        .filter(({ when }) => !when || picked[when.choice]?.includes(when.option))
        .map(({ id }) => id);
      assert.deepEqual([...shown].sort(), [...wanted].sort(), where);
      // What applies only in some cases is in no total.
      for (const { id, optional: isOptional } of route.costs)
        assert.equal(
          optional.some((line) => line.id === id),
          isOptional === true && wanted.includes(id),
          `${where} ${id}`,
        );
    }
});

test('no fee is counted twice', () => {
  forEveryPlan(({ law, optional }, route, where) => {
    const names = [...law, ...optional].flatMap((line) => {
      // Two facilities of a reader can owe the same fee, such as a closing plan for each.
      const when = route.costs.find(({ id }) => id === line.id)?.when;
      return line.fee ? `${nameOf(line.fee)} ${when?.option ?? ''}` : [];
    });
    isOnce(names, where);
  });
});

test('every fee that a step names is paid for, with the charge that goes with it', () => {
  forEveryPlan(({ steps, law, optional }, route, where) => {
    const counted = new Set(feesOf([...law, ...optional]));
    const others = new Set(
      route.costs.flatMap(({ fee, when }) => (fee && when ? nameOf(fee) : [])),
    );
    for (const { permit, lines } of steps) {
      const named = permit.fees ?? (permit.fee ? [permit.fee] : []);
      // A step that covers several sizes names the fee of each. The reader pays one of them.
      const missing = named.filter((fee) => !counted.has(nameOf(fee)) && !others.has(nameOf(fee)));
      assert.deepEqual(missing, [], `${where} ${permit.id}`);
      if (named.length) assert.ok(lines.length, `${where} ${permit.id}`);
      for (const fee of named) {
        const charge = partnerOf(fee, fees);
        if (counted.has(nameOf(fee)) && charge)
          assert.ok(counted.has(nameOf(charge)), `${where} ${nameOf(charge)}`);
      }
    }
  });
});

test('every fee stands at one step, or among the fees that no step explains', () => {
  forEveryPlan(({ steps, unplaced, law, optional }, _, where) => {
    const shown = [...steps.flatMap(({ lines }) => lines), ...unplaced].map(({ id }) => id);
    isOnce(shown, where);
    const paid = [...law, ...optional.filter(({ fee }) => fee)].map(({ id }) => id);
    assert.deepEqual([...shown].sort(), paid.sort(), where);
  });
});

/** A record without some of its optional fields. */
const without = <Of extends object>(record: Of, ...names: string[]): Of =>
  Object.fromEntries(Object.entries(record).filter(([name]) => !names.includes(name))) as Of;

test('a fee that no step explains is named apart, and stays in the sum', () => {
  for (const route of routes) {
    const withoutSteps: Route = {
      ...route,
      costs: route.costs.map((cost) => without(cost, 'step')),
      permits: route.permits.map((permit) => without(permit, 'fee', 'fees')),
    };
    const { law, optional, lawTotals, unplaced, steps } = planOf(withoutSteps, fees);
    const paid = [...law, ...optional.filter(({ fee }) => fee)];
    assert.deepEqual(unplaced.map(({ id }) => id).sort(), paid.map(({ id }) => id).sort());
    assert.ok(steps.every(({ lines }) => !lines.length));
    assert.deepEqual(lawTotals, addUp(law));
  }
});

test('an amount is the one in the fee table, and a missing one says so', () => {
  forEveryPlan(({ law, optional, quotes }, route, where) => {
    for (const { id, fee, amount, note } of [...law, ...optional]) {
      const cost = route.costs.find((item) => item.id === id);
      assert.equal(note, cost?.note, `${where} ${id}`);
      assert.deepEqual(fee, cost?.fee, `${where} ${id}`);
      if (!fee) continue;
      const row = findFee(fees, fee);
      const printed = row?.amount === null ? undefined : (row?.amount ?? 0) * (fee.quantity ?? 1);
      assert.equal(amount?.low, printed, `${where} ${id}`);
      assert.equal(amount?.currency, printed === undefined ? undefined : row?.currency);
    }
    for (const { id, amount } of quotes) assert.equal(amount, undefined, `${where} ${id}`);
  });
});

test('the sum of the fees is the sum of its lines, with a total for each currency', () => {
  forEveryPlan(({ law, lawTotals }, _, where) => {
    assert.deepEqual(lawTotals, addUp(law), where);
    for (const { currency, low, high } of lawTotals) {
      const amounts = law.flatMap(({ amount }) => (amount?.currency === currency ? amount : []));
      assert.equal(
        low,
        amounts.reduce((sum, amount) => sum + amount.low, 0),
        where,
      );
      assert.equal(
        high,
        amounts.reduce((sum, amount) => sum + amount.high, 0),
        where,
      );
    }
  });
});

test('of every fee it is said whether it comes back every year', () => {
  forEveryPlan(({ law, optional, later }, _, where) => {
    const paidAgain = later.again.map(({ line }) => line);
    const said = [...later.yearly, ...paidAgain, ...later.open].map(({ id }) => id);
    isOnce(said, where);
    for (const { id, amount, fee } of law) {
      if (amount?.high !== 0) assert.ok(said.includes(id), `${where} ${id}`);
      // A company is registered once. A question about that would only cost the reader time.
      if (fee?.table.startsWith('cac-'))
        assert.ok(!later.open.some((line) => line.id === id), `${where} ${id}`);
    }
    assert.deepEqual(later.totals, addUp(later.yearly), where);
    const rowOf = ({ fee }: Line) => fee && findFee(fees, fee);
    for (const line of [...later.yearly, ...later.optional]) {
      const first = [...law, ...optional].find(({ id }) => id === line.id);
      assert.ok(first && line.amount && first.amount, `${where} ${line.id}`);
      // The row of a later year says of itself that it comes back.
      assert.equal(rowOf(line)?.everyYear, 'same-fee', `${where} ${line.id}`);
      const { everyYear } = rowOf(first) ?? {};
      if (everyYear === 'same-fee')
        assert.ok(line.amount.high <= first.amount.high, `${where} ${line.id}`);
      else assert.equal(line.fee && nameOf(line.fee), everyYear && nameOf(everyYear), where);
    }
    for (const { line, text } of later.again) {
      assert.equal(rowOf(line)?.again, text, `${where} ${line.id}`);
      assert.equal(rowOf(line)?.everyYear, undefined, `${where} ${line.id}`);
    }
    for (const line of later.open) {
      const { everyYear, again } = rowOf(line) ?? {};
      assert.deepEqual([everyYear, again], [undefined, undefined], `${where} ${line.id}`);
    }
  });
});

test('a later year has the fee for a renewal, for as many steps of storage as the first', () => {
  const route = routes.find(({ id }) => id === 'filling-station');
  assert.ok(route);
  const renewal = planOf(route, fees).later.yearly.flatMap(({ fee, amount }) =>
    fee?.row.startsWith('second-13-3b') ? [[fee.row, fee.quantity, amount?.low]] : [],
  );
  assert.deepEqual(renewal, [
    ['second-13-3b-t1', undefined, 100_000],
    ['second-13-3b-t2', 2, 10_000],
  ]);
});

test('a sum names the sizes that it was worked out for', () => {
  const says = (label: string) => assumptionsOf([{ label }]);
  assert.deepEqual(says('Registering a private company with share capital up to ₦1,000,000'), [
    'share capital up to ₦1,000,000',
  ]);
  assert.deepEqual(says('Calibration authorisation for two storage tanks'), ['two storage tanks']);
  assert.deepEqual(says('Further storage, example of 60,000 litres in all'), [
    '60,000 litres in all',
  ]);
  assert.deepEqual(says('Licence to operate for two years'), []);
  assert.deepEqual(says('Company name reservation'), []);
  // Every example in the records is named.
  forEveryPlan(({ law }, _, where) => {
    const said = assumptionsOf(law).join(' ');
    for (const { label } of law) {
      const [, example] = label.split('example of ');
      if (example) assert.ok(said.includes(example), where);
    }
  });
});

test('a licence for two years costs half of it in each later year', () => {
  const isForTwoYears = ({ fee }: Route['costs'][number]) =>
    fee?.quantity === 2 && findFee(fees, fee)?.per === 'year';
  const route = routes.find(({ costs }) => costs.some(isForTwoYears));
  assert.ok(route);
  const { law, later } = planOf(route, fees);
  const twice = later.yearly.filter(({ id }) =>
    route.costs.some((cost) => cost.id === id && isForTwoYears(cost)),
  );
  assert.ok(twice.length);
  for (const { id, amount } of twice)
    assert.equal(law.find((line) => line.id === id)?.amount?.low, 2 * (amount?.low ?? 0));
});

test('a step of another option is left out, with its fees', () => {
  const conditional = routes.filter(({ permits }) => permits.some(({ when }) => when));
  assert.ok(conditional.length);
  for (const route of conditional)
    for (const picked of everyPick(route)) {
      const shown = new Set(planOf(route, fees, picked).steps.map(({ permit }) => permit.id));
      for (const { id, when } of route.permits)
        assert.equal(
          shown.has(id),
          !when || when.some(({ choice, option }) => picked[choice]?.includes(option)),
          `${route.id} ${id}`,
        );
    }
});

test('the plan begins with the options of the record', () => {
  for (const route of routes)
    assert.deepEqual(planOf(route, fees), planOf(route, fees, startOptions(route)));
});
