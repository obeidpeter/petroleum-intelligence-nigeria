// The catalogue and the page of each dataset, as the worker writes them.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  describeOpposed,
  opposedYears,
  yearlyAverages,
  yearsWithTwoFigures,
} from '../../../../src/shared/averages.ts';
import { formatChange, formatCount, formatNumber } from '../../../../src/shared/format.ts';
import { inputsOf } from '../../../../src/shared/measures.ts';
import { formatPeriod, monthsBetween } from '../../../../src/shared/periods.ts';
import { hasFigure, shownMeasures } from '../../../../src/shared/shown.ts';
import type { SiteData } from '../../../../src/shared/types.ts';
import { openSite, type Element, type Page } from '../site.ts';

const site = await openSite();
const { series, tables, sources, balances, releases } = site.data;
const list = await site.open('/catalogue');
const shown = shownMeasures(site.data);
/** The measures that the site works out from the series. */
const derived = [...shown.values()].flatMap((measure) =>
  measure.formula ? [{ ...measure, formula: measure.formula }] : [],
);

const sourceOf = (id: string) => {
  const source = sources.find((item) => item.id === id);
  assert.ok(source, id);
  return source;
};
const newestOf = (id: string) =>
  series
    .find((item) => item.id === id)
    ?.observations.filter(({ value }) => value !== null)
    .at(-1)?.period ?? '';
/** Whether one of the numbers in a text is this figure, rounded to the decimals it is shown with. */
const shows = (text: string, value: number) =>
  (text.match(/−?\d[\d,]*(\.\d+)?/g) ?? []).some(
    (found) => found === formatNumber(value, found.split('.')[1]?.length ?? 0),
  );
const linksIn = (page: Page, place: string) =>
  page.all(`${place} a`).map(({ attribs }) => attribs['href']);

// ---------- The list ----------

test('every series and table has a row with its source, its newest month and its files', () => {
  assert.equal(
    list.all('.catalogue-list tbody tr').length,
    series.length + derived.length + tables.length,
  );
  for (const { id, shortName, source } of series) {
    const [row] = list.all(`.catalogue-list tr:has(th > a[href="/catalogue/${id}"])`);
    assert.ok(row, id);
    const text = list.text(row);
    assert.ok(text.startsWith(shortName), text);
    assert.ok(text.includes(sourceOf(source).shortLabel), text);
    assert.ok(text.includes(formatPeriod(newestOf(id), 'short')), text);
    for (const format of ['csv', 'json'])
      assert.ok(
        list.one(`a[href="/data/v1/series/${id}.${format}"]`, row).attribs['download'] === '',
      );
    assert.equal(list.all('svg.months', row).length, 1);
  }
  for (const { id, title, rows } of tables) {
    const [row] = list.all(`.catalogue-list tr:has(th > a[href="/catalogue/${id}"])`);
    assert.ok(row, id);
    const text = list.text(row);
    assert.ok(text.startsWith(title), text);
    assert.ok(text.includes(`Table with ${formatCount(rows.length, 'row')}`), text);
    assert.ok(list.one(`a[href="/data/v1/tables/${id}.csv"]`, row));
  }
});

test('a measure that the site works out has a row that says so, in the group of its series', () => {
  assert.ok(derived.length);
  for (const { id, name, group } of derived) {
    const [row] = list.all(`.catalogue-list tr:has(th > a[href="/catalogue/${id}"])`);
    assert.ok(row, id);
    const text = list.text(row);
    assert.ok(text.startsWith(name), text);
    assert.match(text, /, worked out by this site/);
    assert.ok(list.one(`a[href="/data/v1/derived/${id}.csv"]`, row));
    const section = list
      .all('main section')
      .find((item) => list.all(`[href="/catalogue/${id}"]`, item).length);
    assert.equal(list.text(list.one('h2', section)), group);
  }
});

test('the groups are the ones of the records, and the links at the top lead to them', () => {
  const groups = new Set([...series, ...tables].map(({ group }) => group));
  const jumps = list.all('nav[aria-label="Groups"] a');
  assert.deepEqual(new Set(jumps.map((link) => list.text(link))), groups);
  for (const jump of jumps) {
    const section = list.one(jump.attribs['href'] ?? '');
    assert.equal(list.text(list.one('h2', section)), list.text(jump));
  }
});

test('a strip ends in the newest year, and what is older is said in words', () => {
  const newest =
    series
      .map(({ id }) => newestOf(id))
      .sort()
      .at(-1) ?? '';
  const years = list.all('.catalogue-list .year-scale').map((scale) => list.text(scale));
  assert.ok(years.length > 1);
  for (const scale of years) assert.ok(scale.endsWith(newest.slice(0, 4)), scale);
  for (const { observations } of series) {
    const first = observations.find(({ value }) => value !== null)?.period ?? '';
    assert.ok(list.html.includes(`Since ${formatPeriod(first)}`), first);
  }
});

test('the list says which files are for whom and offers itself as a file', () => {
  assert.equal(list.one('#more a[href="/data/v1/index.json"]').attribs['download'], '');
  assert.match(list.text('#more'), /JSON, \d/);
});

// ---------- A series ----------

test('the page of a series says what is counted and shows the newest figure and the files', async () => {
  for (const item of series) {
    const page = await site.open(`/catalogue/${item.id}`);
    assert.equal(page.text('h1'), item.shortName);
    // The first sentence stands at the top, and the section about the method has all of it.
    const lede = page.text('.lede');
    assert.ok(item.description.startsWith(lede), item.id);
    const said = page.all('#method .prose').map((p) => page.text(p));
    assert.equal(
      (lede === item.description ? [lede, ...said] : said).join(' '),
      [item.description, item.method ?? ''].join(' ').replace(/\s+/g, ' ').trim(),
    );
    const top = page.text('.catalogue-newest');
    assert.ok(top.includes(formatPeriod(newestOf(item.id))), top);
    for (const format of ['csv', 'json'])
      assert.ok(linksIn(page, '.catalogue-take').includes(`/data/v1/series/${item.id}.${format}`));
  }
});

test('every month has a block, however far back the record goes', async () => {
  const [longest] = [...series].sort((a, b) => b.observations.length - a.observations.length);
  assert.ok(longest);
  const page = await site.open(`/catalogue/${longest.id}`);
  const scales = page.all('#coverage .year-scale').map((scale) => page.text(scale));
  const [first, last] = [longest.observations[0]?.period, longest.observations.at(-1)?.period];
  assert.ok(first && last);
  assert.ok(scales[0]?.includes(first.slice(0, 4)));
  assert.ok(scales.at(-1)?.includes(last.slice(0, 4)));
  const blocks = page
    .all('#coverage .catalogue-strip .months-run')
    .map(({ attribs }) => /^M(\d+) 8H(\d+)$/.exec(attribs['d'] ?? '') ?? [])
    .reduce((all, [, from, to]) => all + (Number(to) - Number(from) + 2) / 8, 0);
  const reported = longest.observations.filter(({ status }) => status === 'reported').length;
  assert.equal(blocks, reported);
  assert.ok(monthsBetween(first, last) >= reported - 1);
});

/** The row of a month in the table with both official figures. Empty when there is no such table. */
const reconciledIn = (page: Page, period: string): string =>
  page
    .all('#reconciled tbody tr')
    .map((row) => page.text(row))
    .find((row) => row.startsWith(formatPeriod(period, 'short'))) ?? '';

test('every note and every replaced figure is there, with the figure that stands now', async () => {
  for (const item of series) {
    const page = await site.open(`/catalogue/${item.id}`);
    for (const { period, value, note, revisionNote } of item.observations) {
      for (const [text, place] of [
        [note, '#notes'],
        [revisionNote, '#revisions'],
      ] as const) {
        if (!text) continue;
        // One table says it in place of twelve notes that differ only in their figures.
        const both = reconciledIn(page, period);
        if (both && !page.all('#notes').some((own) => page.text(own).includes(text))) {
          const named = text.match(/[\d.,]*\d(?= kb\/d)/g) ?? [];
          // A note without figures names the table that has both.
          assert.ok(named.length || tables.some((own) => text.includes(own.shortTitle)), text);
          for (const figure of named) assert.ok(both.includes(figure), `${both} without ${figure}`);
          continue;
        }
        // Months with the same note share a row, unless something else is noted between them.
        const figures = page
          .all(`${place} tbody tr`)
          .filter((row) => page.text(row).includes(text.replace(/\s+/g, ' ')))
          .map((row) => page.text(page.all('td', row)[0] ?? 'td'));
        assert.ok(figures.length, `${item.id} ${period}: ${text}`);
        // The volume of the record, and not the daily average that the chart shows.
        const { factor = 1 } = shown.get(item.id)?.printed ?? {};
        if (value !== null)
          assert.ok(
            figures.some((figure) => shows(figure, value * factor)),
            `${item.id} ${period}: ${figures.join()}`,
          );
      }
    }
  }
});

test('both official figures of each month stand in one table, with the average of the year', async () => {
  const table = tables.find(({ id }) => id === 'oil-2025-reconciled');
  assert.ok(table);
  const place = (column: string) => table.columns.findIndex(({ id }) => id === column);
  for (const [id, column] of [
    ['combined', 'total'],
    ['crude', 'crude'],
    ['condensate', 'condensate'],
  ] as const) {
    const page = await site.open(`/catalogue/${id}`);
    const rows = page.all('#reconciled tbody tr, #reconciled tfoot tr');
    assert.equal(rows.length, table.rows.length, id);
    for (const [index, record] of table.rows.entries()) {
      const said = page
        .all('th, td', rows[index])
        .map((cell) => page.text(cell))
        .join(' ');
      for (const set of ['monthly', 'reconciled']) {
        const figure = record[place(`${column}-${set}`)];
        assert.ok(typeof figure === 'number' && shows(said, figure), `${id} ${record[0]}: ${said}`);
      }
    }
    assert.ok(linksIn(page, '#reconciled').includes(`/catalogue/${table.id}`), id);
    // Twelve notes that differ only in their figures would say the same once more.
    const notes = page.all('#notes').map((own) => page.text(own));
    assert.ok(!notes.some((text) => text.includes('After reconciliation')), id);
  }
});

test('the whole years of the annual reports stand beside the averages of the months', async () => {
  let compared = 0;
  for (const measure of shown.values()) {
    const { id, unit, digits, published } = measure;
    const page = await site.open(`/catalogue/${id}`);
    const years = yearsWithTwoFigures(measure);
    const rows = page.all('#whole-years tbody tr');
    assert.equal(rows.length, years.length, id);
    for (const [index, { year, months, report }] of years.entries()) {
      const cells = page.all('th, td', rows[index]);
      const [name, own, other, difference, document] = cells.map((cell) => page.text(cell));
      const [, ownBelow, otherBelow] = cells.map((cell) =>
        page
          .all('small', cell)
          .map((small) => page.text(small))
          .join(' '),
      );
      assert.equal(name, String(year));
      assert.ok(own?.startsWith(formatNumber(months.value, digits)), `${id}: ${own}`);
      assert.ok(other?.startsWith(formatNumber(report.value, digits)), `${id}: ${other}`);
      // The volumes as the documents print them stand below the averages of a day.
      if (published && report.published !== undefined) {
        assert.ok(shows(ownBelow ?? '', months.total?.value ?? 0), `${id}: ${ownBelow}`);
        assert.ok(shows(otherBelow ?? '', report.published), `${id}: ${otherBelow}`);
      }
      const [by, all] = [report.value - months.value, months.value];
      const expected =
        unit === '%'
          ? `${formatChange(by, digits)} percentage points`
          : `${formatChange((by / all) * 100, 1)}%`;
      // Nine months are not compared with a year.
      assert.equal(difference, months.isWhole ? expected : 'Months are missing', `${id} ${year}`);
      for (const { source, locator } of report.cites) {
        assert.ok(linksIn(page, '#whole-years').includes(sourceOf(source).url), id);
        assert.ok(document?.toLowerCase().includes(locator.toLowerCase()), document);
      }
      compared++;
    }
    for (const pair of opposedYears(measure))
      assert.ok(page.text('#whole-years').includes(describeOpposed(pair)), id);
  }
  assert.ok(compared > 20, String(compared));
});

test('the year of the table with both sets is the one that the series names', () => {
  const table = tables.find(({ id }) => id === 'oil-2025-reconciled');
  const year = table?.rows.at(-1);
  assert.match(String(year?.[0]), /2025/);
  for (const [id, column] of [
    ['combined', 'total'],
    ['crude', 'crude'],
    ['condensate', 'condensate'],
  ] as const) {
    const figure = (set: string) =>
      year?.[table?.columns.findIndex((own) => own.id === `${column}-${set}`) ?? -1];
    const measure = shown.get(id);
    assert.ok(measure);
    const annual = measure.annual?.find((own) => own.year === 2025);
    const months = yearlyAverages(measure).find((own) => own.year === 2025);
    assert.equal(annual?.value.toFixed(2), Number(figure('reconciled')).toFixed(2), id);
    assert.equal(months?.value.toFixed(2), Number(figure('monthly')).toFixed(2), id);
  }
});

test('a table says which of its columns comes from which file', async () => {
  const page = await site.open('/catalogue/oil-2025-reconciled');
  const files = page.all('#publisher-files tbody tr').map((row) => page.text(row));
  const own = (words: string) => files.find((text) => text.includes(words)) ?? '';
  const [monthly, report] = [own('oil production, January to December 2025'), own('annual report')];
  assert.match(monthly, /“Oil and condensate, monthly table”/);
  assert.doesNotMatch(monthly, /reconciled”/);
  assert.match(report, /“Oil and condensate, reconciled”/);
  assert.doesNotMatch(report, /monthly table”/);
  for (const source of ['nuprc-annual-report-2025', 'nuprc-oil-2025'])
    assert.ok(linksIn(page, 'main').includes(`/sources/${source}`), source);
});

test('gas is shown as a daily average, and the volumes of the publisher stand below it', async () => {
  const averages = series.filter(({ display }) => display.perDay);
  assert.ok(averages.length);
  for (const { id, unit, observations, display } of averages) {
    const page = await site.open(`/catalogue/${id}`);
    assert.ok(page.text('.catalogue-newest').includes(display.unit), id);
    assert.ok(page.text('.catalogue-volumes thead').endsWith(unit), id);
    const rows = page.all('#months .catalogue-volumes tbody tr');
    assert.equal(rows.length, observations.length);
    for (const [index, { period, value }] of [...observations].reverse().entries()) {
      const [month = '', volume = ''] = page
        .all('th, td', rows[index])
        .map((cell) => page.text(cell));
      assert.equal(month, formatPeriod(period));
      if (value !== null) assert.ok(shows(volume, value), `${id} ${period}: ${volume}`);
    }
  }
});

test('the checked sums stand with their total and with each part', async () => {
  for (const { total, parts, title, exceptions } of balances)
    for (const id of [total, ...parts]) {
      const page = await site.open(`/catalogue/${id}`);
      const text = page.text('#sums');
      assert.ok(text.includes(title), `${id}: ${title}`);
      for (const { period, note } of exceptions)
        assert.ok(text.includes(`${formatPeriod(period)}: ${note}`), `${id}: ${note}`);
      // Each of the others is a link.
      for (const other of [total, ...parts].filter((name) => name !== id))
        assert.ok(linksIn(page, '#sums').includes(`/catalogue/${other}`), `${id}: ${other}`);
    }
});

test('the files of the publisher have their address and their checksum', async () => {
  for (const { id, observations } of series) {
    const page = await site.open(`/catalogue/${id}`);
    const used = new Set(observations.flatMap(({ release }) => release ?? []));
    const text = used.size ? page.text('#publisher-files') : '';
    for (const { sha256, fileUrl } of releases.filter((release) => used.has(release.id))) {
      assert.ok(text.includes(sha256), `${id}: ${fileUrl}`);
      assert.ok(linksIn(page, '#publisher-files').includes(fileUrl), `${id}: ${fileUrl}`);
    }
  }
});

test('what is counted, and how, begins with a subject and not with a word for one above', async () => {
  for (const { id } of [...series, ...derived, ...tables]) {
    const page = await site.open(`/catalogue/${id}`);
    for (const paragraph of page.all('#method .flow > p'))
      assert.doesNotMatch(
        page.text(paragraph),
        /^(It|Its|They|Their|These|Those|That|This (?!site|table|series))\b/,
        id,
      );
  }
});

test('a table from two documents names both, each with the columns that it gives', async () => {
  const mixed = tables.filter(({ columns }) => columns.some((column) => column.releases));
  assert.ok(mixed.length);
  for (const { id, columns, release } of mixed) {
    const page = await site.open(`/catalogue/${id}`);
    const [files, citation] = [page.text('#publisher-files'), page.text('#dataset-citation')];
    const used = new Set([release, ...columns.flatMap((column) => column.releases ?? [])]);
    assert.ok(used.size > 1);
    for (const file of releases.filter((item) => used.has(item.id))) {
      assert.ok(files.includes(file.sha256), `${id}: ${file.id}`);
      assert.ok(page.text('main').includes(sourceOf(file.source).shortLabel), `${id}: ${file.id}`);
      const given = columns
        .slice(1)
        .filter((column) => (column.releases ?? [release]).join() === file.id)
        .map(({ label }) => `“${label}”`);
      assert.ok(given.length);
      for (const text of [files, citation])
        for (const name of given) assert.ok(text.includes(name), `${id}: ${name}`);
    }
  }
});

test('the figure of a month without one is not written as zero, and the page says why', async () => {
  const item = series.find(({ observations }) =>
    observations.some(({ status }) => status === 'missing'),
  );
  assert.ok(item, 'no month is without a usable figure any more');
  const page = await site.open(`/catalogue/${item.id}`);
  assert.match(page.text('#coverage'), /no usable figure for/);
});

// ---------- A measure that the site works out ----------

test('the page of a derived measure names its formula and links to both of its measures', async () => {
  for (const { id, name, formula, months } of derived) {
    const page = await site.open(`/catalogue/${id}`);
    assert.equal(page.text('h1'), name);
    for (const input of inputsOf(formula)) {
      assert.ok(linksIn(page, '#method .prose').includes(`/catalogue/${input}`), `${id}: ${input}`);
      const other = await site.open(`/catalogue/${input}`);
      assert.ok(linksIn(other, '#method').includes(`/catalogue/${id}`), `${input}: ${id}`);
    }
    const newest = months.filter(hasFigure).at(-1);
    assert.ok(newest);
    const top = page.text('.catalogue-newest');
    assert.ok(top.includes(formatPeriod(newest.period)) && shows(top, newest.value), top);
    for (const format of ['csv', 'json'])
      assert.ok(linksIn(page, '.catalogue-take').includes(`/data/v1/derived/${id}.${format}`));
  }
});

// ---------- A table ----------

test('a table is shown whole, with every note', async () => {
  for (const { id, title, columns, rows, lastRow, notes } of tables) {
    const page = await site.open(`/catalogue/${id}`);
    assert.equal(page.text('h1'), title);
    const heads = page.all('#table thead th').map((head) => page.text(head));
    assert.equal(heads.length, columns.length);
    for (const [index, { label }] of columns.entries()) assert.ok(heads[index]?.startsWith(label));
    const shown = page.all('#table tbody tr');
    assert.equal(shown.length, rows.length, id);
    for (const [index, row] of rows.entries()) {
      const cells = page.all('th, td', shown[index]).map((cell) => page.text(cell));
      for (const [at, value] of row.entries()) {
        const cell = cells[at] ?? '';
        if (value === null) assert.equal(cell, 'No figure');
        else if (typeof value === 'number')
          assert.equal(Number(cell.replaceAll(',', '').replace('−', '-')), value, `${id}: ${cell}`);
        else assert.ok(cell.length > 0);
      }
    }
    for (const note of notes) assert.ok(page.text('#table').includes(note), note);
    // A total or an average is set apart, and it is not counted with the rows.
    const textsOf = (rows: readonly Element[]) => rows.map((row) => page.text(row));
    const sums = textsOf(page.all('#table tr.table-sum'));
    assert.deepEqual(sums, lastRow ? textsOf(shown.slice(-1)) : [], id);
    if (lastRow)
      assert.match(
        page.text('#table .sec-head p'),
        lastRow === 'total' ? /^\S+ rows and their total, / : /^\S+ rows and the whole year, /,
      );
  }
});

test('a table with figures of several publishers names each of them', async () => {
  const several = tables.filter(({ columns }) => columns.some((column) => column.series));
  assert.ok(several.length);
  for (const { id, source, columns } of several) {
    const page = await site.open(`/catalogue/${id}`);
    const links = new Set(linksIn(page, 'aside'));
    const publishers = new Set(
      [
        source,
        ...series
          .filter((item) => columns.some((column) => column.series === item.id))
          .map((item) => item.source),
      ].map((name) => sourceOf(name).publisherId),
    );
    assert.ok(links.size >= publishers.size, id);
    assert.ok(links.has(`/sources/${source}`), id);
  }
});

// ---------- Terms that allow a link only ----------

/** The same records, with terms for one source that allow a link only. */
const withLinkOnly = (id: string): SiteData => ({
  ...site.data,
  sources: sources.map((source) =>
    source.id === id
      ? { ...source, terms: { ...source.terms, policy: 'link', status: 'restricted' } as const }
      : source,
  ),
});

test('a dataset whose terms allow a link only has no figures, and leads to its publisher', async () => {
  const [item] = series.filter(({ observations }) => observations.length > 12);
  const [table] = tables;
  assert.ok(item && table);
  for (const dataset of [item, table]) {
    const changed = await openSite({
      data: withLinkOnly(dataset.source),
      published: site.data,
    });
    const page = await changed.open(`/catalogue/${dataset.id}`);
    assert.match(page.text('.notice'), /This page has no figures\..*terms of the publisher/);
    assert.ok(linksIn(page, 'main').includes(sourceOf(dataset.source).url));
    assert.equal(page.all('table, svg.months, [data-island="chart/chart"]').length, 0);
    assert.doesNotMatch(page.html, new RegExp(`/data/v1/(series|tables)/${dataset.id}\\.`));
    const values =
      'rows' in dataset
        ? dataset.rows.flat().filter((value) => typeof value === 'number' && value > 999)
        : dataset.observations.flatMap(({ value }) => value ?? []);
    for (const value of values as number[]) {
      assert.ok(!page.html.includes(String(value)), String(value));
      assert.ok(!page.html.includes(formatNumber(value)), formatNumber(value));
    }
    const all = await changed.open('/catalogue');
    const [row] = all.all(`.catalogue-list tr:has(th > a[href="/catalogue/${dataset.id}"])`);
    assert.ok(row);
    assert.match(all.text(row), /Linked only/);
    assert.equal(all.all('svg.months, a[download]', row).length, 0);
    assert.equal(
      all.one(`a[href="${sourceOf(dataset.source).url}"]`, row).attribs['aria-label'],
      `Open the publisher: ${'title' in dataset ? dataset.title : dataset.name}`,
    );
  }
});

test('a dataset that does not exist gives the page for that', async () => {
  assert.equal((await site.fetch('/catalogue/no-such-series')).status, 404);
});
