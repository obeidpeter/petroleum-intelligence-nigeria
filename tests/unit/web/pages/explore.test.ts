// The explorer as the worker writes it. What to expect is worked out from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  averageOf,
  describeOpposed,
  opposedYears,
  yearlyAverages,
  yearsWithTwoFigures,
} from '../../../../src/shared/averages.ts';
import { compareMonths } from '../../../../src/shared/change.ts';
import {
  formatChange,
  formatDate,
  formatNumber,
  formatPercentChange,
} from '../../../../src/shared/format.ts';
import {
  addMonths,
  formatPeriod,
  formatPeriodSpan,
  monthsBetween,
} from '../../../../src/shared/periods.ts';
import {
  hasFigure,
  sharedMonths,
  shownMeasures,
  type ShownMeasure,
} from '../../../../src/shared/shown.ts';
import { nameInText } from '../../../../src/shared/words.ts';
import { reconciledFigures } from '../../../../src/web/lib/reconciled.ts';
import { makeSite } from '../../../../src/web/lib/site.ts';
import { openSite, type Page } from '../site.ts';

const site = await openSite();
const measures = [...shownMeasures(site.data).values()].filter(({ months }) =>
  months.some(hasFigure),
);
const open = (query: Record<string, string | readonly string[]> = {}) =>
  site.open(
    `/explore?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`,
  );

const get = (id: string): ShownMeasure => {
  const measure = measures.find((other) => other.id === id);
  assert.ok(measure, id);
  return measure;
};
const figures = ({ months }: ShownMeasure) => months.filter(hasFigure);
const firstOf = (measure: ShownMeasure) => figures(measure)[0]?.period ?? '';
const lastOf = (measure: ShownMeasure) => figures(measure).at(-1)?.period ?? '';
const valueIn = (measure: ShownMeasure, period: string) =>
  measure.months.find((month) => month.period === period)?.value ?? null;

/** The longest and the shortest record, and two that end in different months. */
const byLength = [...measures].sort(
  (a, b) => monthsBetween(firstOf(b), lastOf(b)) - monthsBetween(firstOf(a), lastOf(a)),
);
const longest = byLength[0] as ShownMeasure;
const latest = [...measures].sort((a, b) =>
  monthsBetween(firstOf(a), firstOf(b)),
)[0] as ShownMeasure;
const oil = get('combined');
const early = measures.find(
  (other) => lastOf(other) < lastOf(oil) && sharedMonths([oil, other]).length > 13,
) as ShownMeasure;

const title = (page: Page) => page.text('#figures-title');
const cells = (page: Page, table: string) =>
  page
    .all(`${table} tbody tr`)
    .map((row) => page.all('th, td', row).map((cell) => page.text(cell)));
const links = (page: Page, within: string) =>
  page.all(`${within} a`).map(({ attribs }) => attribs['href'] ?? '');

// ---------- The first look ----------

test('without a choice the page shows oil and condensate with crude oil, every month', async () => {
  const page = await site.open('/explore');
  const crude = get('crude');
  assert.equal(title(page), 'Oil and condensate, crude oil');
  assert.ok(page.text('#figures').includes(formatPeriodSpan(firstOf(oil), lastOf(oil))));
  assert.equal(page.all('.chips li').length, 2);
  assert.equal(page.all('[data-notice-about]').length, 0);
  const month = sharedMonths([oil, crude]).at(-1) ?? '';
  const before = addMonths(month, -12);
  for (const [index, measure] of [oil, crude].entries()) {
    const row = cells(page, '.comparison')[index] ?? [];
    const now = valueIn(measure, month) ?? 0;
    const then = valueIn(measure, before) ?? 0;
    assert.equal(row[0], measure.shortName);
    assert.ok(row[1]?.startsWith(formatNumber(now, measure.digits)), row[1]);
    assert.ok(row[2]?.startsWith(formatNumber(then, measure.digits)), row[2]);
    const change = compareMonths(measure.months, before, month);
    assert.equal(row[3], formatChange(change.by ?? NaN, measure.digits));
    assert.equal(row[4], formatPercentChange(change.percent ?? NaN));
  }
  page.one('.chart-plot');
});

test('every measure can be chosen, in its group, with its meaning and its months', async () => {
  const page = await site.open('/explore');
  const boxes = page.all('.explore-picker input[name="s"]');
  assert.deepEqual(
    boxes.map(({ attribs }) => attribs['value'] ?? '').toSorted(),
    measures.map(({ id }) => id).toSorted(),
  );
  const ticked = boxes.filter(({ attribs }) => 'checked' in attribs);
  assert.deepEqual(
    ticked.map(({ attribs }) => attribs['value']),
    ['combined', 'crude'],
  );
  assert.deepEqual(
    page.all('.explore-picker legend').map((legend) => page.text(legend)),
    [...new Set(measures.map(({ group }) => group))],
  );
  for (const measure of measures) {
    const row = page.one(`.explore-picker label:has(input[value="${measure.id}"])`);
    const text = page.text(row);
    assert.ok(text.startsWith(measure.name), text);
    assert.ok(text.includes(formatPeriodSpan(firstOf(measure), lastOf(measure), 'short')), text);
    assert.equal(text.includes('Calculated by this site.'), Boolean(measure.formula), text);
  }
});

test('every measure can be read alone, in every way', async () => {
  for (const measure of measures) {
    const month = lastOf(measure);
    for (const mode of ['value', 'index', 'yoy', 'mom']) {
      const page = await open({ s: measure.id, mode });
      assert.equal(title(page).toLowerCase(), measure.shortName.toLowerCase());
      assert.equal(page.all('[data-notice-about]').length, 0, measure.id);
      const [row] = cells(page, '.comparison');
      const value = formatNumber(valueIn(measure, month) ?? 0, measure.digits);
      assert.ok(row?.[1]?.startsWith(value), `${measure.id} ${row?.[1]}`);
    }
  }
});

test('the margin explains each measure, with its source and the words of the glossary', async () => {
  const page = await site.open('/explore');
  const margin = page.text('.explore-about');
  for (const { name, description } of [oil, get('crude')]) {
    assert.ok(margin.includes(name), name);
    assert.ok(margin.includes(description), description);
  }
  const entries = links(page, '.explore-about').filter((href) => href.startsWith('/glossary/'));
  const names = site.data.glossary.flatMap(({ id, term, aliases }) =>
    [term, ...aliases].some((word) => word.toLowerCase() === 'crude oil' || word === oil.unit)
      ? [`/glossary/${id}`]
      : [],
  );
  assert.ok(names.length >= 2);
  assert.deepEqual(entries.toSorted(), names.toSorted());
});

// ---------- What is hard to compare ----------

test('measures that end in different months meet in the newest month that both have', async () => {
  const page = await open({ s: [oil.id, early.id] });
  const month = sharedMonths([oil, early]).at(-1) ?? '';
  assert.match(page.text('.comparison thead'), new RegExp(`^Measure${formatPeriod(month)}`));
  const newest = page.text('.explore-newest');
  assert.ok(
    newest.startsWith(`${formatPeriod(month)} is the newest month that both measures have.`),
  );
  assert.ok(newest.includes(`${nameInText(oil)} ${formatPeriod(lastOf(oil))}`), newest);
  // The month that only one of them has can be read too.
  const [link] = links(page, '.explore-newest');
  const other = await site.open(link ?? '');
  assert.match(other.text('.comparison thead'), new RegExp(`^Measure${formatPeriod(lastOf(oil))}`));
  const row = cells(other, '.comparison')[1] ?? [];
  assert.match(row[1] ?? '', /^(no usable figure|not published yet)$/);
  assert.equal(row[3], 'no figure to compare');
});

test('a long record beside a short one begins where both have figures, and says so', async () => {
  const shared = sharedMonths([longest, latest])[0] ?? '';
  const page = await open({ s: [longest.id, latest.id] });
  const words = page.text('#figures');
  assert.ok(words.includes(`${formatPeriod(shared).split(' ')[0]}`));
  assert.ok(words.includes('from the first month that all of them have.'));
  const whole = page.one(`#figures a[href*="from=${firstOf(longest)}"]`);
  assert.equal(page.text(whole), `Show every month from ${formatPeriod(firstOf(longest))}`);
  const all = await site.open(whole.attribs['href'] ?? '');
  assert.ok(all.text('#figures').includes(formatPeriod(firstOf(longest))));
  assert.ok(!all.text('#figures').includes('from the first month that all'));
});

test('an index begins at 100 in the first month that all measures have, and names it', async () => {
  const page = await open({ s: [oil.id, early.id], mode: 'index', view: 'table' });
  const base = sharedMonths([oil, early])[0] ?? '';
  assert.ok(
    page
      .text('#figures')
      .includes(`${formatPeriod(base)} is 100, the first month that all of them have.`),
  );
  const row = cells(page, '.chart-table').find(([month]) => month === formatPeriod(base));
  assert.deepEqual(row?.slice(1), ['100.0', '100.0']);
});

test('an index without a month that all measures have says so and offers one', async () => {
  const before = addMonths(firstOf(latest), -1);
  const query = { s: [longest.id, latest.id], mode: 'index', to: before };
  const page = await open(query);
  const shared = sharedMonths([longest, latest])[0] ?? '';
  assert.match(
    page.text('.message-empty'),
    /^These measures share no month from .* That month is 100\./,
  );
  // The page begins with the longer record, and the field says so.
  assert.equal(
    page.text('#explore-from option[selected]'),
    formatPeriod(firstOf(longest), 'short'),
  );
  assert.equal(page.all('.explore-take').length, 0);
  const offered = page.one('.message-empty a');
  assert.equal(page.text(offered), `Show the index from ${formatPeriod(shared)}`);
  const index = await site.open(offered.attribs['href'] ?? '');
  assert.equal(index.all('.message-empty').length, 0);
  index.one('.chart-plot');
});

test('months without any figure are explained, with a way to the months on record', async () => {
  const month = firstOf(longest);
  assert.ok(month < firstOf(latest));
  const page = await open({ s: latest.id, from: month, to: month });
  assert.ok(page.text('.message-empty').startsWith(`No figures for ${formatPeriod(month)}`));
  assert.ok(page.text('.message-empty').includes(formatPeriod(firstOf(latest))));
  assert.equal(page.all('.comparison, .chart, .yearly').length, 0);
  const offered = await site.open(page.one('.message-empty a').attribs['href'] ?? '');
  assert.equal(offered.all('.message-empty').length, 0);
});

test('a first month after the last one shows the months between them and says so', async () => {
  const [from, to] = [lastOf(oil), addMonths(lastOf(oil), -5)];
  const page = await open({ s: oil.id, from, to });
  assert.ok(page.text('#figures').includes(formatPeriodSpan(to, from)));
  assert.match(page.text('#figures .notice'), /is after the last/);
  const swapped = await site.open(page.one('#figures .notice a').attribs['href'] ?? '');
  assert.equal(swapped.all('#figures .notice').length, 0);
});

test('measures with four units have a chart each on one calendar', async () => {
  const units = new Map(byLength.map((measure) => [measure.unit, measure]));
  const four = [...units.values()].slice(0, 4);
  const page = await open({ s: four.map(({ id }) => id) });
  assert.equal(cells(page, '.comparison').length, 4);
  assert.equal(page.all('.chart-plot').length, 4);
});

test('with nothing chosen the page offers measures that belong together', async () => {
  const page = await open({ s: 'none' });
  assert.equal(title(page), 'No measure is chosen');
  const offers = links(page, '.message-empty');
  assert.ok(offers.length >= 2);
  for (const offer of offers)
    assert.equal((await site.open(offer)).all('.message-empty').length, 0);
  assert.equal(page.all('select').length, 0);
});

test('a wrong address names each thing that it could not use, and shows the rest', async () => {
  const page = await open({
    ...{ s: ['nothing', 'crude'], from: '2024-13', to: 'today', mode: 'x' },
    ...{ month: '1999-01', with: 'x', view: 'x', zero: 'x' },
  });
  const about = page.all('[data-notice-about]').map(({ attribs }) => attribs['data-notice-about']);
  assert.deepEqual(about.toSorted(), ['from', 'mode', 'month', 's', 'to', 'view', 'with', 'zero']);
  assert.equal(title(page), 'Crude oil');
  const outside = await open({
    s: 'crude',
    from: lastOf(get('crude')),
    month: firstOf(get('crude')),
  });
  assert.equal(outside.all('[data-notice-about="month"]').length, 1);
});

// ---------- The tables ----------

test('the table has the published figures, and leads to the months it leaves out', async () => {
  const page = await open({ s: longest.id, view: 'table' });
  const rows = cells(page, '.chart-table');
  const own = figures(longest);
  assert.ok(rows.length < own.length);
  for (const [index, [month, figure]] of rows.entries()) {
    const expected = own.at(-1 - index);
    assert.equal(month, formatPeriod(expected?.period ?? ''));
    assert.ok(figure?.endsWith(formatNumber(expected?.value ?? NaN, longest.digits)), figure);
  }
  const earlier = await site.open(page.one('.explore-table a').attribs['href'] ?? '');
  const [first] = cells(earlier, '.chart-table');
  assert.equal(first?.[0], formatPeriod(own.at(-1 - rows.length)?.period ?? ''));
});

test('each year has the average of its own months, and the last row that of all months shown', async () => {
  const page = await open({ s: [oil.id, early.id] });
  const rows = cells(page, '.yearly');
  const sum = rows.at(-1) ?? [];
  for (const [index, measure] of [oil, early].entries()) {
    const years = new Map(
      yearlyAverages(measure).map((average) => [String(average.year), average]),
    );
    for (const row of rows.slice(0, -1)) {
      const average = years.get(row[0] ?? '');
      const text = average ? formatNumber(average.value, average.digits) : 'no figure';
      const cell = row[index + 1]?.replace('two official figures: ', '');
      assert.ok(cell?.startsWith(text), `${row[0]} ${cell}`);
    }
    const from = sharedMonths([oil, early])[0] ?? '';
    const shown = averageOf(
      measure,
      measure.months.filter(({ period }) => period >= from),
    );
    assert.ok(sum[index + 1]?.startsWith(formatNumber(shown?.value ?? NaN, shown?.digits ?? 0)));
  }
});

test('the notes of the months shown are there, and no others', async () => {
  const noted = measures.find(({ months }) => months.some(({ note }) => note)) as ShownMeasure;
  const texts = (page: Page) => (page.all('#notes').length ? page.text('#notes') : '');
  const told = new Set(reconciledFigures(makeSite(site.data)).get(noted.id)?.told);
  const all = texts(await open({ s: noted.id }));
  const month = noted.months.find(({ note }) => note)?.period ?? '';
  const one = texts(await open({ s: noted.id, from: month, to: month }));
  for (const { period, note, revisionNote } of noted.months)
    for (const text of [note, revisionNote]) {
      // A table of the site has both figures of such a month, and one line leads to it.
      if (!text || (text === note && told.has(period))) continue;
      assert.ok(all.includes(text), text);
      if (period === month) assert.ok(one.includes(text));
    }
  assert.ok(one.length < all.length);
});

test('a year with a second official figure has it in its cell, and the reports stand below', async () => {
  const addressOf = new Map(site.data.sources.map(({ id, url }) => [id, url]));
  const withTwo = measures.filter((measure) => yearsWithTwoFigures(measure).length);
  assert.ok(withTwo.some(({ formula }) => formula) && withTwo.some(({ formula }) => !formula));
  for (const measure of withTwo) {
    const { id, digits } = measure;
    const years = yearsWithTwoFigures(measure);
    const [first, last] = [years.at(-1)?.year, years[0]?.year];
    const page = await open({ s: id, from: `${first}-01`, to: `${last}-12` });
    const rows = page.all('#years tbody tr').map((row) => page.text(row));
    for (const { year, months, report } of years) {
      const row = rows.find((text) => text.startsWith(String(year))) ?? '';
      assert.ok(row.includes(`${formatNumber(months.value, digits)}`), `${id}: ${row}`);
      const other = `${formatNumber(report.value, digits)} in the annual report`;
      assert.ok(row.includes(other), `${id}: ${row}`);
    }
    const below = links(page, '.explore-others');
    assert.ok(below.includes(`/catalogue/${id}#whole-years`), id);
    for (const { source } of years.flatMap(({ report }) => report.cites))
      assert.ok(below.includes(addressOf.get(source) ?? ''), `${id} without ${source}`);
  }
  // Without such a year, nothing is said.
  const later = await open({ s: 'combined', from: '2026-01' });
  assert.ok(!later.text('#years').includes('annual report'));
});

test('it says when the months and the annual reports do not go the same way', async () => {
  const opposed = measures.filter((measure) => opposedYears(measure).length);
  assert.ok(opposed.some(({ id }) => id === 'gas-flared-share'));
  for (const measure of opposed) {
    const [pair] = opposedYears(measure);
    assert.ok(pair);
    const page = await open({ s: measure.id, from: `${pair.from}-01`, to: `${pair.to}-12` });
    assert.ok(page.text('.explore-others').includes(describeOpposed(pair)), measure.id);
    // One of the two years does not show it.
    const half = await open({ s: measure.id, from: `${pair.to}-01`, to: `${pair.to}-12` });
    assert.ok(!half.text('.explore-others').includes(describeOpposed(pair)), measure.id);
  }
});

test('months that a report gives again lead to the table with both sets', async () => {
  const others = reconciledFigures(makeSite(site.data));
  assert.ok(others.size > 0);
  for (const [id, { table, months, told }] of others) {
    const [from = '', to = ''] = [[...months.keys()][0], [...months.keys()].at(-1)];
    const page = await open({ s: id, from, to });
    assert.ok(links(page, '.explore-others').includes(`/catalogue/${table.id}`), id);
    if (told.length) assert.ok(links(page, '#notes').includes(`/catalogue/${table.id}`), id);
    const other = await open({ s: id, from: '2026-01' });
    assert.ok(!links(other, '#years').includes(`/catalogue/${table.id}`), id);
  }
});

test('a year whose months have notes leads to them', async () => {
  const noted = measures.find(
    ({ annual, months }) => !annual && months.some(({ note }) => note),
  ) as ShownMeasure;
  const page = await open({ s: noted.id });
  assert.deepEqual(links(page, '.explore-others'), ['#notes']);
  assert.ok(page.one('#notes'));
});

test('no list of notes ends with a line for a single one', async () => {
  for (const { id } of measures) {
    const page = await open({ s: id });
    if (page.all('#notes').length) assert.doesNotMatch(page.text('#notes'), /The other 1 /);
  }
});

test('the margin names the documents of the months shown, and no others', async () => {
  const { months } = oil;
  const last = months.filter(hasFigure).at(-1);
  assert.ok(last);
  const page = await open({ s: oil.id, from: last.period, to: last.period });
  const own = new Set(site.data.sources.map(({ url }) => url));
  const documents = (of: Page) => links(of, '.explore-about').filter((link) => own.has(link));
  assert.deepEqual(
    documents(page),
    site.data.sources.filter(({ id }) => last.sources.includes(id)).map(({ url }) => url),
  );
  assert.ok(documents(await open({ s: oil.id })).length > last.sources.length);
});

// ---------- Taking away ----------

test('every series behind the figures can be downloaded whole, and the citation names the source', async () => {
  const derived = measures.find(({ formula }) => formula?.kind === 'share') as ShownMeasure;
  const page = await open({ s: [derived.id, oil.id] });
  const files = links(page, '.downloads');
  assert.ok(files.includes(`/data/v1/series/${oil.id}.csv`));
  assert.ok(!files.some((file) => file.includes(derived.id)));
  assert.equal(new Set(files).size, files.length);
  for (const file of files) assert.equal((await site.fetch(file)).status, 200, file);
  const [own] = figures(oil).at(-1)?.sources ?? [];
  const source = site.data.sources.find(({ id }) => id === own);
  const today = formatDate(site.today);
  for (const citation of ['#explore-citation', '#years-citation']) {
    const text = page.text(citation);
    assert.ok(text.includes(source?.publisher ?? '?'), text);
    // As the guide says: the publisher first, then this site and the day.
    assert.ok(
      text.endsWith(`As shown by Petroleum Intelligence Nigeria, opened on ${today}.`),
      text,
    );
  }
  assert.match(page.text('#years-citation'), /calculated by Petroleum Intelligence Nigeria/);
});

// ---------- Without a script ----------

test('the form alone can choose everything that the address can hold', async () => {
  const page = await open({ s: oil.id, zero: '1' });
  const form = page.one('.explore form');
  assert.equal(form.attribs['method'], 'get');
  assert.equal(form.attribs['action'], '/explore');
  const names = new Set(page.all('[name]', form).map(({ attribs }) => attribs['name']));
  assert.deepEqual([...names].toSorted(), [
    'from',
    'mode',
    'month',
    's',
    'to',
    'view',
    'with',
    'zero',
  ]);
  // An end that the reader has not chosen stays open when the form is sent.
  assert.equal(page.one('#explore-to option[selected]').attribs['value'], '');
  assert.ok(
    page.all('button[type="submit"][data-without-script], [data-without-script] button').length,
  );
  // The chart is drawn by the worker, but its figures are in the table.
  assert.match(page.text('.explore-no-chart'), /needs JavaScript/);
});

test('the search leads to the explorer with the measure that was looked for', async () => {
  const page = await site.open(`/search?${new URLSearchParams({ q: longest.name })}`);
  const [link] = page.all(`main a[href="/explore?s=${longest.id}"]`);
  assert.ok(link);
  assert.equal(title(await site.open(link.attribs['href'] ?? '')), longest.shortName);
});
