import assert from 'node:assert/strict';
import test from 'node:test';
import extractor from '../../../scripts/ingest/nmdpra-factsheet/index.ts';
import { readChange } from '../../../scripts/ingest/nmdpra-factsheet/page.ts';
import { LayoutError } from '../../../scripts/ingest/extractor.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { makePdf, type PrintedText } from '../../fixtures/pdf.ts';
import { makeFactSheet, print, type Edit, type FactSheet } from './nmdpra-factsheet-files.ts';

const read = (...sheets: FactSheet[]) =>
  extractor.read(sheets.map((sheet) => toInputFile(`${sheet.month}.pdf`, makeFactSheet(sheet))));
const table: FactSheet = { month: '2026-11', style: 'table' };
const cards: FactSheet = { month: '2026-09', style: 'cards' };

/** Changes each text that is equal to this one, on every page or on one. */
const swap =
  (from: string, to: string | undefined, onPage?: number): Edit =>
  (text, page) =>
    text.text === from && (onPage ?? page) === page
      ? to === undefined
        ? undefined
        : { ...text, text: to }
      : text;

async function readFigures(sheet: FactSheet) {
  const { documents } = await read(sheet);
  const rows = documents[0]?.observations ?? [];
  return (series: string, period: string) => {
    const found = rows.filter((row) => row.series === series && row.period === period);
    assert.ok(found.length < 2, `${series} ${period} comes twice`);
    return found[0] && [found[0].value, found[0].status];
  };
}

test('the table gives the month and the one before, and the charts the earlier ones', async () => {
  const { documents, checks } = await read(table);
  assert.deepEqual(documents[0]?.release, {
    id: 'nmdpra-factsheet-2026-11',
    source: 'nmdpra-monthly-factsheet',
    title: 'NMDPRA fact sheet, November 2026',
    covers: { from: '2025-11', to: '2026-11' },
  });
  assert.deepEqual(
    checks.map(({ compared, ok }) => [compared, ok]),
    [
      [44, true],
      [13, true],
      [18, true],
      [10, true],
      [8, true],
      [2, true],
      [2, true],
      [11, true],
      [0, true],
    ],
  );
  const figure = await readFigures(table);
  assert.deepEqual(figure('crude-to-refineries', '2026-11'), [0.72, 'provisional']);
  assert.deepEqual(figure('crude-to-refineries', '2026-10'), [0.71, 'reported']);
  assert.deepEqual(figure('petrol-supply', '2026-11'), [48, 'provisional']);
  assert.deepEqual(figure('petrol-supply', '2025-11'), [32, 'reported']);
  assert.deepEqual(figure('petrol-supply-domestic', '2025-12'), [21, 'reported']);
  assert.deepEqual(figure('petrol-imports', '2025-12'), [14, 'reported']);
  assert.deepEqual(figure('petrol-stock-days', '2026-05'), [21.6, 'reported']);
  assert.deepEqual(figure('petrol-consumption', '2026-01'), [42, 'reported']);
  assert.deepEqual(figure('aviation-fuel-supply', '2025-11'), [2, 'reported']);
  assert.deepEqual(figure('lpg-supply', '2026-10'), [5.6, 'reported']);
  assert.deepEqual(figure('gas-supply', '2026-01'), [4.86, 'reported']);
  assert.equal(figure('gas-supply', '2025-12'), undefined);
  // Each issue prints the use by sector for its own month only.
  assert.deepEqual(figure('gas-to-power', '2026-11'), [0.512, 'provisional']);
  assert.deepEqual(figure('gas-to-commercial', '2026-11'), [0.623, 'provisional']);
  assert.deepEqual(figure('gas-to-industry', '2026-11'), [0.534, 'provisional']);
  assert.equal(figure('gas-to-power', '2026-10'), undefined);
});

test('a part that is too small to carry a figure is left out, and not taken for zero', async () => {
  const figure = await readFigures(table);
  assert.deepEqual(figure('diesel-supply', '2026-04'), [10.9, 'reported']);
  assert.deepEqual(figure('diesel-supply-domestic', '2026-04'), [10.5, 'reported']);
  assert.equal(figure('diesel-imports', '2026-04'), undefined);
});

test('a figure that stands alone in the upper part of a bar is not taken for the lower one', async () => {
  const { documents } = await read({
    ...table,
    // The lower part loses its figure in every month but the last two.
    edit: (text, page) =>
      page === 4 && text.size === 8 && text.y > 270 && text.x < 460 ? undefined : text,
  });
  const rows = documents[0]?.observations ?? [];
  const has = (series: string) =>
    rows.find((row) => row.series === series && row.period === '2025-12')?.value;
  assert.equal(has('diesel-imports'), 5);
  assert.equal(has('diesel-supply-domestic'), undefined);
});

test('no figure for the export plant, for propane or for one company is taken', async () => {
  const { documents } = await read(table);
  const rows = documents[0]?.observations ?? [];
  const series = new Set(rows.map((row) => row.series));
  assert.equal(series.size, 22);
  assert.ok(![...series].some((id) => /nlng|lpg-consumption|refinery$/.test(id)));
  const exported = Number(print('gas exports', 12));
  assert.ok(!rows.some(({ value }) => value === exported));
});

test('the cards of September 2026 give the same figures', async () => {
  const { documents, checks } = await read(cards);
  assert.deepEqual(
    checks.filter(({ ok }) => !ok),
    [],
  );
  assert.equal(documents[0]?.release.covers.from, '2025-09');
  const figure = await readFigures(cards);
  assert.deepEqual(figure('crude-to-refineries', '2026-09'), [0.72, 'provisional']);
  assert.deepEqual(figure('crude-to-refineries', '2026-08'), [0.71, 'reported']);
  assert.deepEqual(figure('petrol-imports', '2026-09'), [16, 'provisional']);
  // The cards have no parts for the month before, so these come from the chart.
  assert.deepEqual(figure('petrol-imports', '2026-08'), [14, 'reported']);
  assert.deepEqual(figure('aviation-fuel-supply', '2026-08'), [3.1, 'reported']);
  assert.deepEqual(figure('diesel-stock-days', '2026-08'), [46, 'reported']);
  // The stock of these two is printed for the month of the issue only.
  assert.deepEqual(figure('aviation-fuel-stock-days', '2026-09'), [72, 'provisional']);
  assert.deepEqual(figure('lpg-stock-days', '2026-09'), [11.2, 'provisional']);
  assert.equal(figure('lpg-stock-days', '2026-08'), undefined);
});

test('an issue of January reaches back into the year before', async () => {
  const figure = await readFigures({ month: '2027-01', style: 'table' });
  assert.deepEqual(figure('gas-supply', '2027-01'), [5.16, 'provisional']);
  assert.deepEqual(figure('gas-supply', '2026-12'), [5.13, 'reported']);
  assert.deepEqual(figure('petrol-supply', '2026-01'), [32, 'reported']);
});

test('with two issues, the older one gives only what the newer one does not print', async () => {
  const { documents } = await read({ ...table, month: '2026-10' }, table);
  const [newer, older] = documents;
  assert.equal(newer?.release.id, 'nmdpra-factsheet-2026-11');
  assert.deepEqual(
    older?.observations
      ?.filter(({ period }) => period === '2026-10')
      .map(({ series, status }) => [series, status]),
    [
      ['gas-to-power', 'reported'],
      ['gas-to-commercial', 'reported'],
      ['gas-to-industry', 'reported'],
    ],
  );
  await assert.rejects(
    read(table, { ...table, edit: swap('Fact Sheet', 'Factsheet') }),
    /2026-11\.pdf and 2026-11\.pdf are both of November 2026/,
  );
});

const failures: [name: string, sheet: FactSheet, check: RegExp][] = [
  [
    'the parts in the table do not make up the total',
    { ...table, edit: swap('32.0', '32.3', 2) },
    /domestic supply and imports make up the receipts/,
  ],
  [
    'a chart has another figure than the highlights',
    { ...table, edit: swap('5.7', '5.9', 5) },
    /the LPG chart and pages have the same volumes as the highlights/,
  ],
  [
    'the petrol chart has another figure than the highlights',
    { ...table, edit: swap('48.0', '48.2', 3) },
    /the charts repeat the highlights/,
  ],
  [
    'an LPG volume differs by as little as 0.1',
    { ...table, edit: swap('5.7', '5.8', 5) },
    /the LPG chart and pages have the same volumes as the highlights/,
  ],
  [
    'the gas supply in the highlights is wrong by 0.05',
    { ...table, edit: swap(print('gas', 12), (Number(print('gas', 12)) + 0.05).toFixed(3), 2) },
    /^November 2026: the gas chart has the same supply as the highlights$/,
  ],
  [
    'the crude oil in the highlights is not that of the whole month',
    { ...table, edit: swap('0.720', '0.722', 2) },
    /^November 2026: the crude oil of the month, divided by its days, is the daily average$/,
  ],
  [
    'the page of stock has another figure than the highlights',
    { ...table, edit: swap('47.0', '46.0', 6) },
    /the pages of receipts, stock and consumption repeat the highlights/,
  ],
  [
    'the stock on land and at sea is not the total',
    { ...table, edit: swap('18.0', '18.3', 6) },
    /stock on land and at sea makes up the days of petrol stock/,
  ],
  [
    'the gas supply is not the sum of its parts',
    { ...table, edit: swap('4.920', '4.960', 8) },
    /domestic gas and gas for export plants make up the gas supply/,
  ],
];
for (const [name, sheet, check] of failures)
  test(`a check fails when ${name}`, async () => {
    const { checks } = await read(sheet);
    const failed = checks.filter(({ ok }) => !ok).map((item) => item.name);
    assert.match(failed.join(), check);
  });

test('the gas use of a group is compared with the change that the issue prints', async () => {
  const october: FactSheet = { ...table, month: '2026-10' };
  const last = async (...sheets: FactSheet[]) =>
    (await read(...sheets)).checks.filter(({ name }) => /gas use by sector/.test(name));
  const [november, before] = await last(october, table);
  assert.deepEqual([november?.compared, november?.ok, november?.exceptions], [3, true, []]);
  // October has no September beside it, and the output says so.
  assert.deepEqual([before?.compared, before?.ok], [0, true]);
  assert.match(
    before?.exceptions.join() ?? '',
    /^gas-to-power, gas-to-commercial, gas-to-industry: not compared, because the issue of September 2026 is not among the files\. Check them by eye$/,
  );
  for (const [figure, wrong] of [
    ['0.512', '0.612'],
    ['0.623', '0.629'],
    ['0.534', '0.524'],
  ] as const) {
    const [check] = await last(october, { ...table, edit: swap(figure, wrong, 9) });
    assert.equal(check?.ok, false, `${figure} read as ${wrong}`);
  }
  // An issue two months older does not help.
  const [gap] = await last({ ...table, month: '2026-09' }, table);
  assert.equal(gap?.compared, 0);
});

test('the printed change has the sign of its arrow', () => {
  assert.equal(readChange('▲', '16%', 'gas'), 16);
  assert.equal(readChange('▼', '4%', 'gas'), -4);
  assert.equal(readChange('▼', '<1%', 'gas'), -0.5);
  assert.throws(() => readChange('', 'new', 'gas to power'), /gas to power: "new" is not a change/);
});

const move =
  (matches: (text: PrintedText, page: number) => boolean, x: number, y = 0): Edit =>
  (text, page) =>
    matches(text, page) ? { ...text, x: text.x + x, y: text.y + y } : text;

const layouts: [name: string, sheet: FactSheet, message: RegExp][] = [
  [
    'the pages have another heading, as before September 2026',
    { ...table, edit: swap('Midstream and Downstream Statistics:', 'NMDPRA Fact Sheet') },
    /^2026-11\.pdf: page 2 does not start with "Midstream and Downstream Statistics:"/,
  ],
  [
    'one page is of another month',
    { ...table, edit: swap('November 2026', 'October 2026', 5) },
    /page 2 is of November 2026 and another page of October 2026/,
  ],
  [
    'the cover names other days',
    { ...cards, edit: swap('This factsheet presents key statistics for 1-30 September 2026.', '') },
    /the first page should say that the issue is for 1–30 September 2026/,
  ],
  [
    'the highlights compare other months',
    { ...table, edit: swap('October vs November 2026', 'September vs November 2026') },
    /the highlights compare "September vs November 2026"/,
  ],
  [
    'a row of the table has another unit',
    { ...table, edit: swap('ML/D', 'KT/D', 2) },
    /"PMS Daily Receipts KT\/D" should be in ML\/D/,
  ],
  [
    'a row of the table has another name',
    { ...table, edit: swap('Natural Gas Supply', 'Domestic Gas Supply') },
    /a row "Domestic Gas Supply Bcf\/d" that is not known or comes twice/,
  ],
  [
    'a row of the table is missing',
    {
      ...table,
      edit: (text, page) => (page === 2 && text.y > 620 && text.y < 640 ? undefined : text),
    },
    /the table with the highlights has no row for ATK consumption/,
  ],
  [
    'a figure of the table is missing',
    { ...table, edit: swap('13.2', undefined, 2) },
    /the row "AGO Consumption ML\/D" has 0 figures for November, not one/,
  ],
  [
    'the columns of the table have other headings',
    { ...table, edit: swap('NOV', 'YEAR TO DATE') },
    /the table with the highlights has no column "NOV"/,
  ],
  [
    'a card has another unit',
    { ...cards, edit: swap('Bcf/d, incl. NLNG', 'Bcf/d') },
    /the highlights have no card "Gas supply", "Bcf\/d, incl\. NLNG"/,
  ],
  [
    'a card has another order',
    { ...cards, edit: swap('Import', 'Export', 2) },
    /the card "Petrol \(PMS\)", "Daily receipt · ML\/D" says ".* Export 16\.0/,
  ],
  [
    'a chart is in another unit',
    {
      ...cards,
      edit: (text, page) =>
        page === 5 ? { ...text, text: text.text.replace('KILOTONNES', 'TONNES') } : text,
    },
    /the chart of LPG receipts is not in the expected unit/,
  ],
  [
    'a chart is missing',
    { ...table, edit: swap('Trends in PMS days sufficiency', 'Petrol stock') },
    /there is no chart of petrol stock/,
  ],
  [
    'a chart lacks a month',
    {
      ...table,
      edit: (text, page) => (page === 5 && text.text === 'Dec' ? undefined : text),
    },
    /the chart of LPG receipts should show November 2025 to November 2026, and shows Nov Jan/,
  ],
  [
    'a chart starts in another year',
    { ...table, edit: swap('2025', '2024', 5) },
    /the chart of LPG receipts should start in November 2025, and the years below it are 2024 2026/,
  ],
  [
    'the axis of a chart does not start at zero',
    { ...table, edit: swap('0', '1', 5) },
    /the chart of LPG receipts has no axis that starts at 0/,
  ],
  [
    'the axis of a chart is not even',
    { ...table, edit: swap('4', '5', 5) },
    /the chart of LPG receipts has an axis that is not even/,
  ],
  [
    'a figure stands between two bars',
    { ...table, edit: move((text, page) => page === 5 && text.text === '4.7', 15) },
    /the chart of LPG receipts has "4\.7" among the bars, which is not the figure of a month/,
  ],
  [
    'a figure stands at another height than its bar',
    { ...table, edit: move((text, page) => page === 5 && text.text === '4.7', 0, -25) },
    /the chart of LPG receipts has figures for January 2026 that do not fit the bar/,
  ],
  [
    'the parts of the bars change places',
    {
      ...table,
      edit: (text, page) =>
        page === 5 && text.text === '3.2' ? { ...text, y: text.y - 40 } : text,
    },
    /the chart of LPG receipts has figures for January 2026 that do not fit the parts of the bar/,
  ],
  [
    'a bar has no total',
    { ...table, edit: swap('2.0', undefined, 4) },
    /the chart of aviation fuel receipts has no figure for November 2025/,
  ],
  [
    'the stock is not in days',
    { ...table, edit: swap('days', 'weeks', 6) },
    /list of the days of stock: the figures should be in days/,
  ],
  [
    'a fifth product joins the list of consumption',
    {
      ...table,
      edit: (text, page) =>
        page === 7 && text.text.startsWith('of 3.0')
          ? [text, { ...text, text: '1.4', y: 185, x: 338 }, { ...text, y: 185 }]
          : text,
    },
    /list of consumption against the benchmark: there should be one figure for each/,
  ],
  [
    'the gas use is compared with another month',
    {
      ...table,
      edit: swap('DAILY AVERAGE · BCF/D · VS OCTOBER', 'MONTHLY TOTAL · BCF · VS OCTOBER'),
    },
    /the list of gas use by sector should be a daily average in Bcf\/d against OCTOBER/,
  ],
  [
    'a group of gas users is missing',
    { ...table, edit: swap('Gas to commercial', 'Gas to homes') },
    /the list of gas use by sector has no figure for gas to commercial/,
  ],
  [
    'the chart of crude oil is in another unit',
    {
      ...cards,
      edit: (text, page) =>
        page === 10 ? { ...text, text: text.text.replace('BARRELS', 'TONNES') } : text,
    },
    /the chart of crude oil receipts is not in the expected unit/,
  ],
];
for (const [name, sheet, message] of layouts)
  test(`the extractor stops when ${name}`, () =>
    assert.rejects(read(sheet), (error) => {
      assert.ok(error instanceof LayoutError);
      assert.match(error.message, message);
      return true;
    }));

test('the extractor stops at an issue of pictures', () =>
  assert.rejects(
    async () => extractor.read([toInputFile('august.pdf', makePdf([[], [], []]))]),
    /^LayoutError: august\.pdf: no page has text; the issues before September 2026 are pictures/,
  ));
