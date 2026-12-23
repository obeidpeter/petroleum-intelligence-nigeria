import assert from 'node:assert/strict';
import test from 'node:test';
import type { Data } from '../../../src/data/load.ts';
import { DataError, validate } from '../../../src/data/validate.ts';
import type { Asset, BusinessRoute, Metric, Observation } from '../../../src/shared/types.ts';
import { makeData } from '../../fixtures/dataset.ts';

const crude = ({ dataset }: Data) => dataset.metrics['crude'] as Metric;
const january = (data: Data) => crude(data).rows[0] as Observation;
const asset = ({ dataset }: Data) => dataset.gis.assets[0] as Asset;
const route = ({ dataset }: Data) => dataset.founders.routes[0] as BusinessRoute;

const faults: [name: string, change: (data: Data) => void, message: RegExp][] = [
  ['date', (data) => (data.dataset.checkedOn = 'today'), /checkedOn "today" is not a date/],
  ['series source', (data) => (crude(data).source = 'nope'), /crude: unknown source "nope"/],
  ['prototype name', (data) => (crude(data).source = 'constructor'), /unknown source/],
  ['unit', (data) => (crude(data).unit = ''), /crude: no unit/],
  ['geography', (data) => (crude(data).geography = 'Kano'), /geography is "Kano"/],
  ['period', (data) => (january(data).period = '2025-13'), /2025-13: the period is not a month/],
  ['order', (data) => crude(data).rows.reverse(), /crude, 2025-02: the months are not in order/],
  ['duplicate', (data) => crude(data).rows.unshift({ ...january(data) }), /appears twice/],
  ['status', (data) => (january(data).status = 'guess' as 'reported'), /unknown status "guess"/],
  ['negative value', (data) => (january(data).value = -5), /value -5 does not fit/],
  ['absent value', (data) => (january(data).value = null), /value null does not fit/],
  ['row source', (data) => (january(data).source = 'nope'), /2025-01: unknown source "nope"/],
  ['part and whole', (data) => (january(data).value = 1001), /crude \(1001\) is larger than comb/],
  ['whole series', (data) => delete data.dataset.metrics['gas'], /needs both "domestic" and "gas"/],
  ['boundaries', (data) => data.boundaries.features.pop(), /unitCount is 1, .* has 0 areas/],
  ['layer', (data) => (asset(data).layer = 'nope'), /alpha: unknown layer "nope"/],
  ['asset link', (data) => (asset(data).url = 'http://x.example'), /is not an https address/],
  ['route count', (data) => data.dataset.founders.routes.pop(), /expected 3 routes, found 2/],
  ['route source', (data) => route(data).source_ids.push('nope'), /one: unknown source "nope"/],
];

test('valid data passes', () => validate(makeData()));

for (const [name, change, message] of faults)
  test(`a fault is named: ${name}`, () => {
    const data = makeData();
    change(data);
    assert.throws(() => validate(data), { name: 'DataError', message });
  });

test('every problem is listed at once', () => {
  const data = makeData();
  crude(data).unit = '';
  asset(data).layer = 'nope';
  assert.throws(
    () => validate(data),
    (error) => error instanceof DataError && error.problems.length === 2,
  );
});
