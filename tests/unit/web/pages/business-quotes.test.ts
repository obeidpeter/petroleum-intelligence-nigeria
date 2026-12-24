// The prices that a reader types: how they stand in the address, and how they are added.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readQuotes, withQuotes, writeQuotes } from '../../../../src/web/pages/business/quotes.ts';

const naira = (amount: number) => ({ currency: 'NGN' as const, low: amount, high: amount });
const dollars = (amount: number) => ({ currency: 'USD' as const, low: amount, high: amount });

test('the amounts can be read from the address again', () => {
  const quotes = { land: '2,500,000', 'power-supply': '300000.50', staff: '0' };
  const hash = writeQuotes(quotes);
  assert.equal(hash, '#quotes=land:2500000,power-supply:300000.5,staff:0');
  assert.deepEqual(readQuotes(hash), {
    land: '2,500,000',
    'power-supply': '300,000.50',
    staff: '0',
  });
});

test('what is no amount is in no address', () => {
  assert.equal(writeQuotes({}), '');
  assert.equal(writeQuotes({ land: '', power: 'much', staff: '-5' }), '');
});

test('a link with nonsense leaves the fields empty', () => {
  for (const hash of [
    '',
    '#steps',
    '#quotes=',
    '#quotes=land',
    '#quotes=land:',
    '#quotes=land:many',
    '#quotes=land:1e9',
    '#quotes=<b>:5',
    '#quotes=land:99999999999999999999',
    '#quotes=%00:1',
  ])
    assert.deepEqual(readQuotes(hash), {}, hash);
  assert.deepEqual(readQuotes('#quotes=land:5,power:x,staff:7'), { land: '5', staff: '7' });
});

test('quotes are added to the naira fees only, and a missing one is counted', () => {
  const fees = [naira(1000), dollars(20)];
  assert.deepEqual(withQuotes(['land', 'power'], {}, fees), { totals: fees, missing: 2 });
  assert.deepEqual(withQuotes(['land', 'power'], { land: '500', power: 'x' }, fees), {
    totals: [naira(1500), dollars(20)],
    missing: 1,
  });
  // A price for something that the choice of the reader does not have.
  assert.deepEqual(withQuotes(['land'], { land: '1', plant: '900' }, fees), {
    totals: [naira(1001), dollars(20)],
    missing: 0,
  });
  assert.deepEqual(withQuotes(['land'], { land: '7' }, []), { totals: [naira(7)], missing: 0 });
});

test('a range of fees stays a range', () => {
  const range = { currency: 'NGN' as const, low: 100, high: 300 };
  assert.deepEqual(withQuotes(['land'], { land: '50' }, [range]).totals, [
    { currency: 'NGN', low: 150, high: 350 },
  ]);
});
