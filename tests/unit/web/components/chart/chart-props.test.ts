// What the worker sends to the charts, compared with the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { siteData } from '../../../../../src/data/dataset.ts';
import { loadData } from '../../../../../src/data/load.ts';
import { listMeasures } from '../../../../../src/shared/measures.ts';
import { addMonths, parsePeriod } from '../../../../../src/shared/periods.ts';
import type { Entity } from '../../../../../src/shared/types.ts';
import { chartProps, partsProps } from '../../../../../src/web/components/chart/chart-props.ts';
import { showMeasures } from '../../../../../src/web/components/chart/figures.ts';
import { makeSite } from '../../../../../src/web/lib/site.ts';
import { openSite } from '../../site.ts';

const site = makeSite(siteData(await loadData('data')));
const series = (id: string) => site.get('series', id);
const isKnown = ({ value }: Entity.Observation) => value !== null;
const daysIn = (period: string) => {
  const { year, month } = parsePeriod(period);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

test('a chart covers the whole record, and its sources are those of the figures', () => {
  const props = chartProps(site, { id: 'oil', measures: ['combined', 'crude'] });
  const { observations, source } = series('combined');
  assert.equal(props.from, observations.find(isKnown)?.period);
  assert.equal(props.to, observations.at(-1)?.period);
  const ids = new Set(
    ['combined', 'crude'].flatMap((id) =>
      series(id)
        .observations.filter(isKnown)
        .map(({ release }) => (release ? site.get('releases', release).source : source)),
    ),
  );
  assert.deepEqual(new Set(props.sources.map(({ id }) => id)), ids);
  for (const { id, url, readOn, title } of props.sources) {
    const record = site.get('sources', id);
    assert.deepEqual([url, readOn, title], [record.url, record.checkedOn, record.title]);
  }
});

test('gas is shown as a daily average of the published volume', () => {
  const { observations, display } = series('gas');
  const newest = observations.filter(isKnown).at(-1);
  assert.ok(newest?.value && display);
  const { measures, from, to } = chartProps(site, { id: 'gas', measures: ['gas'] });
  const [gas] = showMeasures(measures, from, to).measures;
  const month = gas?.months.find(({ period }) => period === newest.period);
  const average = newest.value / display.divisor / daysIn(newest.period);
  assert.ok(Math.abs((month?.value ?? NaN) - average) < 1e-5);
  assert.equal(gas?.unit, display.unit);
});

test('a range, a way to show it and measures without a line are passed on', () => {
  const props = chartProps(site, {
    ...{ id: 'oil', measures: ['combined', 'crude', 'condensate'], withoutLine: ['condensate'] },
    ...{ from: '2025-01', to: '2025-06', mode: 'yoy', explore: true },
  });
  assert.deepEqual(props.explore, {
    ...{ s: 'combined,crude,condensate', from: '2025-01', to: '2025-06', mode: 'yoy' },
  });
  assert.deepEqual(
    props.measures.map(({ noLine }) => noLine),
    [undefined, undefined, true],
  );
  // Twelve months more, to compare with.
  assert.equal(props.measures[0]?.start, '2024-01');
  assert.throws(() => chartProps(site, { id: 'a', measures: ['no-such-measure'] }), RangeError);
});

test('the parts of the gas and what is left over make up the total', () => {
  const total = 'gas';
  const parts = ['gas-field-use', 'domestic', 'gas-exports', 'gas-flared', 'gas-shrinkage'];
  const known = series(total).observations.filter(isKnown);
  for (const { period } of known) {
    const props = partsProps(site, { id: 'a', title: 'Gas', total, parts, month: period });
    assert.ok(props, period);
    const { unit, digits, printed, bars, total: whole, rest } = props.data;
    const { display } = series(total);
    assert.deepEqual(
      [unit, digits, printed?.unit],
      [display.unit, display.digits, series(total).unit],
    );
    parts.forEach((id, index) => {
      const own = series(id).observations.find((month) => month.period === period);
      const bar = bars[index];
      assert.equal(bar?.printed ?? null, own?.value ?? null, `${id} ${period}`);
      const average = own?.value ? own.value / 1000 / daysIn(period) : own?.value;
      assert.ok(Math.abs((bar?.value ?? 0) - (average ?? 0)) < 1e-9, `${id} ${period}`);
    });
    // The volumes add up, and so do the daily averages, but for what is left out by rounding.
    const sumOf = (figure: 'value' | 'printed') =>
      [...bars, ...(rest ? [rest] : [])].reduce((all, bar) => all + (bar[figure] ?? 0), 0);
    assert.ok(Math.abs(sumOf('printed') - (whole?.printed ?? NaN)) < 0.001, period);
    assert.ok(Math.abs(sumOf('value') - (whole?.value ?? NaN)) < 0.001, period);
  }
  const newest = partsProps(site, { id: 'a', title: 'Gas', total, parts });
  assert.equal(newest?.month, known.at(-1)?.period);
  assert.equal(
    partsProps(site, { id: 'a', title: 'Gas', total, parts, month: '1999-01' }),
    undefined,
  );
});

// ---------- What the worker writes ----------

const { open } = await openSite({ extraPages: 'tests/fixtures/pages' });

test('without a script a chart gives the newest figures, its sources and every month', async () => {
  const page = await open('/charts?s=combined,crude');
  const { observations } = series('combined');
  const digits = listMeasures(site).find(({ id }) => id === 'combined')?.digits ?? 0;
  const rows = page.all('#lines tbody tr').map((row) => page.text(row));
  assert.equal(rows.length, observations.length);
  for (const { period, value } of observations.filter(isKnown)) {
    const written = new Intl.NumberFormat('en-GB', {
      ...{ minimumFractionDigits: digits, maximumFractionDigits: digits },
    }).format(value ?? NaN);
    const { year } = parsePeriod(period);
    assert.ok(
      rows.some((row) => row.includes(`${year}`) && row.includes(written)),
      `${period} ${written}`,
    );
  }
  assert.ok(page.all('#lines .chart-readout b').length === 3);
  // The place for the lines is there only when a script can draw them.
  for (const plot of page.all('#lines .chart-plot')) assert.ok('data-needs-script' in plot.attribs);
  assert.equal(page.all('#lines [role="slider"]').length, 0);
});

test('a chart of months without any figure says why, and names no source', async () => {
  const { observations } = series('petrol-stock-days');
  const before = addMonths(observations.find(isKnown)?.period ?? '', -1);
  const page = await open(`/charts?s=petrol-stock-days&from=${before}&to=${before}`);
  assert.match(page.text('#lines'), /No figures for .*before the first month on record\./);
  assert.equal(page.all('#lines .chart-source, #lines details').length, 0);
});

test('four measures of the longest record stay within the size of a page', async () => {
  const longest = [...site.series]
    .sort((a, b) => b.observations.length - a.observations.length)
    .slice(0, 4)
    .map(({ id }) => id);
  const { html } = await open(`/charts?s=${longest.join()}`);
  assert.ok(Buffer.byteLength(html) < 200_000, `${Buffer.byteLength(html)} bytes`);
});
