// The start page as the worker writes it, on several days and with records that have not happened
// yet. What to expect is worked out from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { compareMonths } from '../../../../src/shared/change.ts';
import { statusWords } from '../../../../src/shared/coverage.ts';
import {
  formatChange,
  formatDate,
  formatDaysAway,
  formatNumber,
} from '../../../../src/shared/format.ts';
import { addDays, daysOf, nextExpected } from '../../../../src/shared/freshness.ts';
import { addMonths, daysInMonth, formatPeriod } from '../../../../src/shared/periods.ts';
import { hasFigure, shownMeasures } from '../../../../src/shared/shown.ts';
import type { Entity, SiteData } from '../../../../src/shared/types.ts';
import { openSite, type Page } from '../site.ts';

const { data: records, today, open } = await openSite();
const home = await open('/');

type Row = Entity.Observation;

/** The records with other months for some series. */
const withMonths = (ids: readonly string[], change: (rows: readonly Row[]) => Row[]): SiteData => ({
  ...records,
  series: records.series.map((series) =>
    ids.includes(series.id) ? { ...series, observations: change(series.observations) } : series,
  ),
});
/** One month with another figure, or a month more. */
const setMonth = (rows: readonly Row[], row: Row): Row[] =>
  [...rows.filter(({ period }) => period !== row.period), row].sort((a, b) =>
    a.period < b.period ? -1 : 1,
  );
const openHome = async (data: SiteData, day = today) =>
  (await openSite({ data, today: day })).open('/');

const oilSeries = ['combined', 'crude'];
const seriesOf = (id: string) => {
  const series = records.series.find((other) => other.id === id);
  assert.ok(series, id);
  return series;
};
const measureOf = (id: string) => {
  const measure = shownMeasures(records).get(id);
  assert.ok(measure, id);
  const newest = measure.months.filter(hasFigure).at(-1);
  assert.ok(newest, id);
  return { ...measure, newest };
};
const oil = measureOf('combined');
const next = nextExpected(oil.newest.period, daysOf(oil.cadence));

/** What the strip says about one publication, after its month and its status. */
const nextIn = (page: Page, name: string): string => {
  const cell = page.all('.freshness > div').find((item) => page.text(item).startsWith(name));
  assert.ok(cell, name);
  return page
    .all('.freshness-next', cell)
    .map((item) => page.text(item))
    .join(' ');
};
const lede = (page: Page) => page.text('.lede');
const hrefs = (page: Page, within: string) =>
  page.all(`${within} a`).map(({ attribs }) => attribs['href'] ?? '');

// ---------- The finding ----------

test('the title says the newest figure in words and rounded', () => {
  const title = home.text('h1');
  assert.ok(title.startsWith('Nigeria produced '), title);
  assert.ok(title.endsWith(` in ${formatPeriod(oil.newest.period)}`), title);
  const million = Number(/([\d.]+) million barrels of oil and condensate a day/.exec(title)?.[1]);
  assert.ok(Math.abs(million * 1000 - oil.newest.value) <= oil.newest.value / 100, title);
});

test('below it stand the exact figure, both changes, the status and the source', () => {
  const { period, value, status, sources } = oil.newest;
  const text = lede(home);
  assert.ok(text.includes(`${formatNumber(value)} kb/d (thousand barrels a day)`), text);
  assert.ok(text.includes(`It is ${statusWords[status]}: `), text);
  for (const before of [1, 12]) {
    const { from, by } = compareMonths(oil.months, addMonths(period, -before), period);
    if (by === null) assert.ok(text.includes(`There is no figure for ${formatPeriod(from)}`), text);
    else {
      const change = `${by > 0 ? 'up' : 'down'} ${formatNumber(Math.abs(by))} kb/d`;
      assert.ok(text.includes(change), `${change} is not in "${text}"`);
      assert.ok(text.includes(`from ${formatPeriod(from)}`), text);
    }
  }
  const source = records.sources.find(({ id }) => id === sources[0]);
  assert.deepEqual(hrefs(home, '.home-source'), [source?.url, '/catalogue/combined']);
});

test('three ways lead into the site from the first screen', () => {
  assert.deepEqual(hrefs(home, '.top .side'), ['/explore', '/business', '/ask']);
});

test('the title of the tab names the month', () => {
  assert.ok(home.text('title').includes(formatPeriod(oil.newest.period)));
});

// ---------- On other days, and with other months ----------

test('the strip says when the next month can come any day, and when it is later than usual', async () => {
  const states = [
    [addDays(next.on, -1), ''],
    [next.on, `${formatPeriod(next.period)} is expected any day: `],
    [addDays(next.on, 14), `${formatPeriod(next.period)} is expected any day: `],
    [addDays(next.on, 15), `${formatPeriod(next.period)} is later than usual: `],
  ] as const;
  for (const [day, words] of states) {
    const text = nextIn(await openHome(records, day), 'Oil');
    assert.ok(words ? text.startsWith(words) : text === '', `${day}: "${text}"`);
  }
});

test('without a usual day the strip names the day of the last look, and calls nothing late', async () => {
  const data: SiteData = {
    ...records,
    series: records.series.map((series) =>
      oilSeries.includes(series.id)
        ? { ...series, cadence: { lookAfterDays: daysOf(series.cadence) } }
        : series,
    ),
  };
  const lookedOn = formatDate(
    records.sources.find(({ id }) => id === oil.newest.sources[0])?.checkedOn ?? '',
  );
  assert.equal(nextIn(await openHome(data, addDays(next.on, -1)), 'Oil'), '');
  for (const day of [next.on, addDays(next.on, 100)])
    assert.equal(
      nextIn(await openHome(data, day), 'Oil'),
      `${formatPeriod(next.period)} was not out on ${lookedOn}, and no usual day for it is known`,
    );
});

test('a month that has just come out is the finding, and the one after it is not due', async () => {
  const value = 1234.5;
  const data = withMonths(oilSeries, (rows) =>
    setMonth(rows, { period: next.period, value, status: 'provisional' }),
  );
  const page = await openHome(data, next.on);
  assert.ok(page.text('h1').endsWith(` in ${formatPeriod(next.period)}`));
  assert.ok(page.text('h1').includes('1.23 million barrels'));
  assert.ok(lede(page).includes('1,234.50 kb/d'));
  assert.ok(lede(page).includes(`from ${formatPeriod(oil.newest.period)}`));
  assert.ok(lede(page).includes('It is provisional: the figure can still change.'));
  assert.equal(nextIn(page, 'Oil'), '');
  // The trend lines and the chart follow.
  const years = page.all('.key-figures thead [aria-hidden] span').map((year) => page.text(year));
  assert.equal(years.at(-1), next.period.slice(0, 4));
});

test('a newest month without a usable figure is named, and an older one is the finding', async () => {
  const data = withMonths(oilSeries, (rows) =>
    setMonth(rows, { period: next.period, value: null, status: 'missing' }),
  );
  // The next one would be late by now if this month had not come out at all.
  const page = await openHome(data, addDays(next.on, 15));
  const sentence = `The publisher gives no usable figure for ${formatPeriod(next.period)}.`;
  assert.ok(page.text('h1').endsWith(` in ${formatPeriod(oil.newest.period)}`));
  assert.ok(lede(page).endsWith(sentence), lede(page));
  assert.equal(nextIn(page, 'Oil'), sentence);
});

test('a revised month says so', async () => {
  const data = withMonths(oilSeries, (rows) =>
    rows.map((row) => (row.period === oil.newest.period ? { ...row, status: 'revised' } : row)),
  );
  const text = lede(await openHome(data));
  assert.ok(
    text.endsWith('It is revised: a later document of the publisher replaced an earlier figure.'),
  );
});

test('a comparison without a figure is said and never left out', async () => {
  const before = addMonths(oil.newest.period, -1);
  const data = withMonths(oilSeries, (rows) =>
    rows.map((row) => (row.period === before ? { ...row, value: null, status: 'missing' } : row)),
  );
  const page = await openHome(data);
  assert.ok(lede(page).includes(`There is no figure for ${formatPeriod(before)} to compare with.`));
  const changes = page.all('.key-figures tbody tr:first-child .key-figures-change');
  assert.equal(page.text(changes[0] ?? ''), 'no figure to compare');
  // The break in the line is explained below the table.
  const note = `Oil and condensate and crude oil: The publisher gives no usable figure for ${formatPeriod(before)}.`;
  assert.ok(page.text('.home-notes p').includes(note));
});

// ---------- The newest figures ----------

test('each measure has its newest figure, its month, its status, its source and a page', () => {
  const rows = home.all('.key-figures tbody tr');
  const found = rows.map((row) => {
    const [name] = home.all('.key-figures-name > a', row);
    assert.ok(name);
    return { row, name: home.text(name), href: name.attribs['href'] ?? '' };
  });
  const ids = found.map(({ href }) => new URL(href, 'https://site.example').searchParams.get('s'));
  assert.ok(['combined', 'crude', 'gas', 'domestic', 'gas-flared'].every((id) => ids.includes(id)));
  assert.ok(['rigs-active', 'petrol-supply', 'petrol-stock-days'].every((id) => ids.includes(id)));
  assert.ok(ids.includes('price-crude'));
  for (const [index, { row, name }] of found.entries()) {
    const measure = measureOf(ids[index] ?? '');
    const { newest, digits, unit } = measure;
    const text = home.text(row);
    assert.equal(name, measure.shortName);
    assert.ok(text.includes(`${formatNumber(newest.value, digits)} ${unit}`), text);
    assert.ok(text.includes(`${formatPeriod(newest.period)}, ${statusWords[newest.status]}`), text);
    const source = records.sources.find(({ id }) => id === newest.sources[0]);
    assert.ok(hrefs(home, '.key-figures').includes(source?.url ?? ''), measure.id);
    const { by } = compareMonths(measure.months, addMonths(newest.period, -12), newest.period);
    assert.ok(text.includes(by === null ? 'no figure to compare' : formatChange(by, digits)), text);
  }
});

test('the strip has each publication with its own newest month', () => {
  const cells = home.all('.freshness > div').map((cell) => home.text(cell));
  const short = (id: string) => formatPeriod(measureOf(id).newest.period, 'short');
  const expected = ['combined', 'gas', 'rigs-active', 'petrol-supply', 'price-crude'].map(short);
  assert.equal(cells.length, expected.length);
  for (const [index, month] of expected.entries())
    assert.ok(cells[index]?.includes(month), `${cells[index]} without ${month}`);
});

test('every short unit of the table is explained on the page', () => {
  const units = new Set(home.all('.figure-value small').map((unit) => home.text(unit)));
  for (const unit of [...units].filter((name) => name.includes('/')))
    assert.ok(
      unit === 'kb/d' || home.text('.home-notes p').includes(`${unit} is `),
      `${unit} is not explained`,
    );
});

// ---------- Oil over time, and where the gas went ----------

test('the chart shows oil with crude oil, and a sentence says what the line shows', () => {
  const values = oil.months.filter(hasFigure);
  const highest = values.reduce((most, month) => (month.value > most.value ? month : most));
  const first = values[0]?.period ?? '';
  assert.equal(home.text('#oil-title'), `Oil and condensate since ${formatPeriod(first)}`);
  assert.ok(home.text('#oil .sec-head p').includes(formatPeriod(highest.period)));
  assert.equal(home.one('#oil [data-island]').attribs['data-when'], 'visible');
  home.one('#oil .chart-plot');
  // Without a script the same months can be read in the table of the explorer.
  assert.ok(hrefs(home, '#oil').some((href) => href.startsWith('/explore?s=combined,crude')));
});

const parts = ['gas-field-use', 'domestic', 'gas-exports', 'gas-flared', 'gas-shrinkage'];
const barsOf = (page: Page) =>
  page.all('#gas tbody tr').map((row) => page.all('th, td', row).map((cell) => page.text(cell)));

test('the gas section has a bar for each part and the total, with the published volumes', () => {
  const gas = measureOf('gas');
  const rows = barsOf(home);
  const { period } = gas.newest;
  assert.ok(home.text('#gas-title').endsWith(` in ${formatPeriod(period)}`));
  /** "2.209 68,482.84 MMSCF": the daily average, and below it the volume of the month. */
  const written = ({ unit, display }: SiteData['series'][number], volume: number) => {
    const perDay = volume / display.divisor / daysInMonth(period);
    return `${formatNumber(perDay, display.digits)}${formatNumber(volume)} ${unit}`;
  };
  for (const id of parts) {
    const series = seriesOf(id);
    const month = series.observations.find((other) => other.period === period);
    const row = rows.find(([name]) => name?.startsWith(series.shortName));
    const value = month?.value ?? null;
    assert.ok(row, series.shortName);
    assert.equal(
      row[1],
      value === null ? statusWords[month?.status ?? 'missing'] : written(series, value),
    );
  }
  const total = rows.at(-1);
  assert.equal(total?.[1], written(seriesOf('gas'), gas.newest.published ?? NaN));
  assert.ok(home.text('#gas .sec-head p').includes('cubic feet of gas a day: '));
});

test('what the rounding of the publisher leaves over has a row of its own', async () => {
  const { period } = measureOf('gas').newest;
  const whole = 1000;
  const shares: Record<string, number> = {
    ...{ gas: whole, 'gas-field-use': 300.01, domestic: 250, 'gas-exports': 380 },
    ...{ 'gas-flared': 60, 'gas-shrinkage': 9.98 },
  };
  const data: SiteData = {
    ...records,
    series: records.series.map((series) =>
      series.id in shares
        ? {
            ...series,
            observations: series.observations.map((row): Row =>
              row.period === period
                ? { ...row, value: shares[series.id] ?? null, status: 'reported' }
                : row,
            ),
          }
        : series,
    ),
  };
  const page = await openHome(data);
  const rows = barsOf(page);
  const rest = rows.find(([name]) => name?.startsWith('Left over by the publisher’s rounding'));
  assert.equal(rest?.[1], '0.0000.01 MMSCF');
  assert.ok(page.text('#gas .sec-head p').endsWith('flared 6.0% and lost to shrinkage 1.0%.'));
});

// ---------- Dates, changes and the map ----------

test('the next dates are five different events, the nearest first, with the days left', () => {
  const items = home.all('#dates .body .dated-list > li');
  assert.equal(items.length, 5);
  const ids = items.map(({ attribs }) => attribs['id'] ?? '');
  assert.equal(new Set(ids).size, ids.length);
  for (const [index, id] of ids.entries()) {
    const event = records.calendar.find((other) => other.id === id);
    const item = items[index];
    assert.ok(event && item, id);
    assert.ok(home.text(item).includes(event.title));
    assert.ok(home.all('a', item).some(({ attribs }) => attribs['href'] === `/calendar#${id}`));
    // Every event with a fixed day has its distance worked out from today.
    if (event.date && !event.endDate && !event.deadline)
      assert.ok(home.text(item).toLowerCase().includes(formatDaysAway(event.date, today)));
  }
});

test('the three newest changes lead to their texts', () => {
  const items = home.all('#dates .side .dated-list > li');
  assert.equal(items.length, Math.min(3, records.changes.length));
  for (const [index, change] of records.changes.slice(0, 3).entries()) {
    const own = home.all('a', items[index]).map(({ attribs }) => attribs['href']);
    assert.ok(home.text(items[index] ?? '').includes(change.title));
    assert.deepEqual(own, [`/changes#${change.id}`]);
  }
});

test('the map section counts every record once in its layer and once by its status', () => {
  const total = records.assets.length;
  assert.equal(home.text('#map-title'), `${total} facilities on the map`);
  const counts = (list: string) =>
    home.all(`#map ${list} .layer-shape-count`).map((count) => Number(home.text(count)));
  const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);
  assert.equal(sum(counts('.layer-shape-counts')), total);
  const byStatus = home
    .all('#map .layer-shape-legend li')
    .map((entry) => home.text(entry))
    .filter((entry) => /^(Operating|Not operating|Status not stated)/.test(entry));
  assert.equal(sum(byStatus.map((entry) => Number(/\d+$/.exec(entry)?.[0]))), total);
  for (const { id } of records.layers)
    assert.equal(
      hrefs(home, '#map .layer-shape-counts').includes(`/map?layers=${id}`),
      records.assets.some(({ layer }) => layer === id),
      id,
    );
  assert.equal(home.all('#map svg[role="img"]').length, 2);
});
