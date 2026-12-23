// The monthly fact sheet of the NMDPRA, in the layout with text that started in September 2026.
// docs/refresh/nmdpra-factsheet.md tells how to load an issue, and what the older issues need.
import { addMonths, daysInMonth, formatPeriod } from '../../../src/shared/periods.ts';
import { readPdf, rowsOf, type PdfText } from '../../lib/pdf.ts';
import {
  compare,
  expectLayout,
  readEach,
  readNumber,
  type Check,
  type ExtractedObservation,
  type Extractor,
  type InputFile,
  type Pair,
} from '../extractor.ts';
import { readChart, type Bar } from './chart.ts';
import { products, readHighlights, type Highlights, type Product } from './highlights.ts';
import {
  centreOf,
  cleanTexts,
  findText,
  isFigure,
  linesOf,
  readChange,
  readIssueMonth,
} from './page.ts';

/** Which row of the highlights belongs to which series. */
const highlightSeries: Record<string, string> = {
  crude: 'crude-to-refineries',
  gas: 'gas-supply',
  'PMS supply': 'petrol-supply',
  'PMS domestic': 'petrol-supply-domestic',
  'PMS imports': 'petrol-imports',
  'PMS stock': 'petrol-stock-days',
  'PMS consumption': 'petrol-consumption',
  'AGO supply': 'diesel-supply',
  'AGO domestic': 'diesel-supply-domestic',
  'AGO imports': 'diesel-imports',
  'AGO stock': 'diesel-stock-days',
  'AGO consumption': 'diesel-consumption',
  'ATK supply': 'aviation-fuel-supply',
  'ATK stock': 'aviation-fuel-stock-days',
  'ATK consumption': 'aviation-fuel-consumption',
  'LPG supply': 'lpg-supply',
  'LPG domestic': 'lpg-supply-domestic',
  'LPG imports': 'lpg-imports',
  'LPG stock': 'lpg-stock-days',
  // The use of LPG is not loaded: some issues count propane, and others do not.
};

const perDay = String.raw`( PER |\/)DAY`;

/** The charts whose bars show receipts in two parts, or stock on land and at sea. */
const charts = [
  {
    key: 'PMS supply',
    name: 'petrol receipts',
    title: /^(PMS receipts: |Monthly [Rr]eceipts of Premium Motor Spirit \(PMS\)$)/,
    unit: new RegExp(`MILLION LITRES${perDay}`),
    parts: ['PMS domestic', 'PMS imports'],
  },
  {
    key: 'AGO supply',
    name: 'diesel receipts',
    title: /^(AGO receipts: |Monthly [Rr]eceipts of Automotive Gas Oil \(AGO\)$)/,
    unit: new RegExp(`MILLION LITRES${perDay}`),
    parts: ['AGO domestic', 'AGO imports'],
  },
  {
    key: 'LPG supply',
    name: 'LPG receipts',
    title: /^(LPG receipts: |Monthly [Rr]eceipts of Liquefied Petroleum Gas \(LPG\)$)/,
    unit: new RegExp(`KILOTON(NE)?S${perDay}`),
    parts: ['LPG domestic', 'LPG imports'],
  },
  {
    key: 'ATK supply',
    name: 'aviation fuel receipts',
    title: /^(ATK domestic receipts$|Monthly [Rr]eceipts of Aviation Turbine Kerosene \(ATK\)$)/,
    unit: new RegExp(`MILLION LITRES${perDay}`),
  },
  {
    key: 'PMS stock',
    name: 'petrol stock',
    title: /^Trends in PMS days sufficiency$/i,
    unit: /STOCK DAYS/,
    parts: ['inland', 'marine'],
  },
  {
    key: 'PMS consumption',
    name: 'petrol consumption',
    title: /^Average daily consumption of PMS( per month)?$/i,
    unit: new RegExp(String.raw`MILLION LITRES${perDay}|\(ML\/D\)`),
  },
] as const;

export default {
  title: 'NMDPRA fact sheet, monthly PDF, since September 2026',

  async read(files) {
    const issues = (await readEach(files, readIssue)).sort((a, b) => (a.month < b.month ? 1 : -1));
    const given = new Set<string>();
    const documents = issues.map(({ file, month, observations }, index) => {
      expectLayout(
        issues[index + 1]?.month !== month,
        `${file.name} and ${issues[index + 1]?.file.name} are both of ${formatPeriod(month)}`,
      );
      // The newest issue counts. An older one adds what only it prints, such as the use of gas.
      const own = observations.filter(({ series, period }) => !given.has(`${series} ${period}`));
      for (const { series, period } of own) given.add(`${series} ${period}`);
      const periods = observations.map(({ period }) => period).sort();
      return {
        file,
        release: {
          id: `nmdpra-factsheet-${month}`,
          source: 'nmdpra-monthly-factsheet',
          title: `NMDPRA fact sheet, ${formatPeriod(month)}`,
          covers: { from: periods[0] ?? month, to: month },
        },
        observations: own.map((row) => ({
          ...row,
          // Only the newest month of the newest issue may still change without a word.
          status: index === 0 && row.period === month ? ('provisional' as const) : row.status,
        })),
      };
    });
    const checks = issues.flatMap(({ checks: own, ...issue }, index) => [
      ...own,
      compareSectors(issue, issues[index + 1]),
    ]);
    return { documents, checks };
  },
} satisfies Extractor;

interface Issue {
  file: InputFile;
  month: string;
  observations: ExtractedObservation[];
  /** The gas use of each group in the month of the issue. */
  sectors: Sector[];
  checks: Check[];
}

async function readIssue(file: InputFile): Promise<Issue> {
  const pages = (await readPdf(file.bytes)).map(cleanTexts);
  expectLayout(
    pages.some((texts) => texts.length),
    'no page has text; the issues before September 2026 are pictures, and were loaded by hand',
  );
  const month = readIssueMonth(pages);
  const before = addMonths(month, -1);
  const highlights = readHighlights(pages, month);
  const days = readStock(pages);

  const found = new Map<string, ExtractedObservation>();
  const add = (series: string | undefined, period: string, value: number | undefined) => {
    if (series === undefined || value === undefined || found.has(`${series} ${period}`)) return;
    found.set(`${series} ${period}`, { series, period, value, status: 'reported' });
  };

  // The highlights come first, so the charts add only what the highlights do not have.
  for (const [key, highlight] of highlights) {
    add(highlightSeries[key], month, highlight.now);
    add(highlightSeries[key], before, highlight.before);
  }
  for (const product of products)
    add(highlightSeries[`${product} stock`], month, days.get(product));

  const from = addMonths(month, -12);
  const repeated: Pair[] = [];
  const sums: Pair[] = [];
  const stockSums: Pair[] = [];
  /** Pairs a figure of a chart with the one in the highlights, when both are there. */
  const confirm = (key: string, period: string, found: number | undefined): Pair[] => {
    const highlight = highlights.get(key);
    const expected = period === month ? highlight?.now : highlight?.before;
    return period < before || expected === undefined || found === undefined
      ? []
      : [{ at: `${key}, ${period}`, found, expected }];
  };
  for (const chart of charts) {
    const [lowerKey, upperKey] = 'parts' in chart ? chart.parts : [];
    const hasParts = lowerKey !== undefined;
    for (const bar of readChart(pages, { ...chart, from, to: month, hasParts })) {
      const { period, total, lower, upper } = bar;
      const parts: [string | undefined, number | undefined][] = [
        [chart.key, total],
        [lowerKey, lower],
        [upperKey, upper],
      ];
      for (const [key, value] of parts) {
        if (key === undefined) continue;
        repeated.push(...confirm(key, period, value));
        add(highlightSeries[key], period, value);
      }
      if (lower !== undefined && upper !== undefined)
        (chart.key === 'PMS stock' ? stockSums : sums).push({
          at: `${chart.name}, ${period}`,
          found: lower + upper,
          expected: total,
        });
    }
  }

  const gas = readGasChart(pages, month);
  for (const { period, total } of gas) add('gas-supply', period, total);
  const sectors = readSectors(pages, before);
  for (const { series, value } of sectors) add(series, month, value);

  const onPages = [
    ...pairUp('supply', readReceipts(pages), highlights),
    ...pairUp('stock', days, highlights),
    ...pairUp('consumption', readConsumption(pages), highlights),
  ];
  // The volumes of LPG are so small that 0.1 would be a large mistake.
  const isLpgVolume = ({ at }: Pair) => at.startsWith('LPG') && !at.startsWith('LPG stock');

  const observations = [...found.values()];
  return {
    file,
    month,
    observations,
    sectors,
    checks: [
      compare(
        `${formatPeriod(month)}: domestic supply and imports make up the receipts`,
        [
          ...(['PMS', 'AGO', 'LPG'] as const).flatMap((product) =>
            addUp(highlights, product, month),
          ),
          ...sums,
        ],
        0.1,
        { unit: 'million litres or thousand tonnes a day' },
      ),
      compare(
        `${formatPeriod(month)}: stock on land and at sea makes up the days of petrol stock`,
        stockSums,
        0.1,
        { unit: 'days' },
      ),
      compare(
        `${formatPeriod(month)}: the charts repeat the highlights`,
        repeated.filter((pair) => !isLpgVolume(pair)),
        0.1,
        { unit: 'million litres a day or days' },
      ),
      compare(
        `${formatPeriod(month)}: the pages of receipts, stock and consumption repeat the highlights`,
        onPages.filter((pair) => !isLpgVolume(pair)),
        0.1,
        { unit: 'million litres a day or days' },
      ),
      compare(
        `${formatPeriod(month)}: the LPG chart and pages have the same volumes as the highlights`,
        [...repeated, ...onPages].filter(isLpgVolume),
        0,
        { unit: 'thousand tonnes a day' },
      ),
      compare(
        `${formatPeriod(month)}: the gas chart has the same supply as the highlights`,
        gas.flatMap(({ period, total }) => confirm('gas', period, total)),
        0,
        { unit: 'billion cubic feet a day' },
      ),
      // The highlights have a day of the month on average, and the chart has the whole month.
      compare(
        `${formatPeriod(month)}: the crude oil of the month, divided by its days, is the daily average`,
        readCrudeChart(pages, month).flatMap(({ period, total }) =>
          confirm('crude', period, total / daysInMonth(period)),
        ),
        0.001,
        { unit: 'million barrels a day' },
      ),
      compare(
        `${formatPeriod(month)}: domestic gas and gas for export plants make up the gas supply`,
        gas.flatMap(({ period, total, lower, upper }) =>
          lower === undefined || upper === undefined
            ? []
            : [{ at: period, found: lower + upper, expected: total }],
        ),
        0.011,
        { unit: 'billion cubic feet a day' },
      ),
    ],
  };
}

function addUp(highlights: Highlights, product: Product, month: string): Pair[] {
  const [total, domestic, imports] = ['supply', 'domestic', 'imports'].map((part) =>
    highlights.get(`${product} ${part}`),
  );
  if (!total || !domestic || !imports) return [];
  return [
    { at: `${product}, ${month}`, found: domestic.now + imports.now, expected: total.now },
    ...(total.before === undefined || domestic.before === undefined || imports.before === undefined
      ? []
      : [
          {
            at: `${product}, ${addMonths(month, -1)}`,
            found: domestic.before + imports.before,
            expected: total.before,
          },
        ]),
  ];
}

const pairUp = (part: string, figures: Map<Product, number>, highlights: Highlights): Pair[] =>
  [...figures].flatMap(([product, found]) => {
    const expected = highlights.get(`${product} ${part}`)?.now;
    return expected === undefined ? [] : [{ at: `${product} ${part}`, found, expected }];
  });

// ---------- The figures for the four products side by side ----------

const productNames: Record<Product, RegExp> = {
  PMS: /^petrol\b/i,
  AGO: /^diesel\b/i,
  ATK: /^aviation fuel\b/i,
  LPG: /^(LPG|cooking gas)$/i,
};

/** Gives each figure to the product whose name stands above it. */
function readByProduct(texts: PdfText[], figures: PdfText[], name: string): Map<Product, number> {
  const top = Math.min(...figures.map(({ y }) => y));
  const names = products.flatMap((product) => {
    const own = texts.filter(({ text, y }) => productNames[product].test(text) && y < top);
    return own.map((text) => ({ product, x: text.x, centre: centreOf(text) }));
  });
  const found = new Map(
    figures.map((figure) => {
      const distance = (item: (typeof names)[number]) =>
        Math.min(Math.abs(item.centre - centreOf(figure)), Math.abs(item.x - figure.x));
      const [nearest] = names.toSorted((a, b) => distance(a) - distance(b));
      expectLayout(nearest && distance(nearest) < 40, `${name}: "${figure.text}" has no product`);
      return [nearest.product, readNumber(figure.text, name)] as const;
    }),
  );
  expectLayout(
    figures.length === products.length && found.size === products.length,
    `${name}: there should be one figure for each of ${products.join(', ')}`,
  );
  return found;
}

/** The figures in large letters on a page, above a line. */
const largeFigures = (texts: PdfText[], from: number, to: number) =>
  texts.filter((text) => isFigure(text) && text.size > 15 && text.y > from && text.y < to);

function readReceipts(pages: PdfText[][]): Map<Product, number> {
  const name = 'list of daily average receipts';
  const { texts, title } = findText(pages, /^Daily average receipts? of key petroleum/i, name);
  const area = texts.filter(({ y }) => y > title.y);
  return readByProduct(area, largeFigures(area, title.y, title.y + 70), name);
}

function readStock(pages: PdfText[][]): Map<Product, number> {
  const name = 'list of the days of stock';
  const { texts, title } = findText(pages, /^AVERAGE DAILY STOCK SUFFICIENCY/, name);
  const end = title.y + 250;
  const area = texts.filter(({ y }) => y > title.y && y < end);
  const figures = largeFigures(area, title.y, end);
  const units = area.filter(({ text }) => text === 'days');
  expectLayout(units.length === figures.length, `${name}: the figures should be in days`);
  return readByProduct(area, figures, name);
}

function readConsumption(pages: PdfText[][]): Map<Product, number> {
  const name = 'list of consumption against the benchmark';
  const { texts, title } = findText(pages, /CONSUMPTION AS SHARE OF BENCHMARK$/, name);
  const area = texts.filter(({ y }) => y > title.y && y < title.y + 200);
  const figures = area.filter(
    (figure) =>
      isFigure(figure) &&
      area.some(
        ({ text, x, y }) =>
          /^of \d+\.\d (ML|KT)\/D$/.test(text) &&
          Math.abs(y - figure.y) < 2 &&
          x > figure.x &&
          x - figure.x - figure.width < 15,
      ),
  );
  return readByProduct(area, figures, name);
}

// ---------- Crude oil ----------

/** The crude oil that refineries received in each month of the year, in million barrels. */
const readCrudeChart = (pages: PdfText[][], month: string): Bar[] =>
  readChart(pages, {
    name: 'crude oil receipts',
    title:
      /^(Crude receipt by refineries: domestic and import|Crude Oil Received by Domestic Refineries)$/,
    unit: /MILLION BARRELS PER MONTH|DOMESTIC AND IMPORT \(MB\)/,
    from: `${month.slice(0, 4)}-01`,
    to: month,
    hasParts: true,
  });

// ---------- Gas ----------

const gasTitle = /^Natural gas utilisation in Nigeria/i;

/** The supply of each month of the year. The parts are only compared, and never stored. */
function readGasChart(pages: PdfText[][], month: string): Bar[] {
  const { title } = findText(pages, gasTitle, 'chart of gas supply');
  const isInTitle = title.text.includes('Bcf/d');
  return readChart(pages, {
    name: 'gas supply',
    title: gasTitle,
    unit: isInTitle ? /TOTAL GAS SUPPLIED \(DAILY AVERAGE\)/ : /BILLION CUBIC FEET PER DAY/,
    from: `${month.slice(0, 4)}-01`,
    to: month,
    hasParts: true,
  });
}

const sectorNames: Record<string, RegExp> = {
  'gas-to-power': /^gas[- ]to[- ]power$/i,
  'gas-to-commercial': /^gas[- ]to[- ]commercial$/i,
  'gas-to-industry': /^gas[- ]based[- ]industries$/i,
};

interface Sector {
  series: string;
  value: number;
  /** The change against the month before that the issue prints, in percent. */
  change: number;
}

/** The gas delivered to three groups of users. The issue prints only its own month. */
function readSectors(pages: PdfText[][], before: string): Sector[] {
  const name = 'list of gas use by sector';
  const { texts, title } = findText(pages, /^Sectoral gas utilisation$/i, name);
  const start = linesOf(
    texts.filter(({ x, y }) => y > title.y && y < title.y + 16 && Math.abs(x - title.x) < 3),
  ).join(' ');
  const month = formatPeriod(before).split(' ')[0]?.toUpperCase();
  expectLayout(
    start === `DAILY AVERAGE · BCF/D · VS ${month}`,
    `the ${name} should be a daily average in Bcf/d against ${month}, not "${start}"`,
  );
  const rows = rowsOf(texts.filter(({ y }) => y > title.y + 16 && y < title.y + 160));
  return Object.entries(sectorNames).map(([series, pattern]) => {
    const row = rows.find(([first]) => first && pattern.test(first.text));
    const [, figure, arrow, change] = row ?? [];
    const where = series.replaceAll('-', ' ');
    expectLayout(
      figure && isFigure(figure) && centreOf(figure) < 240,
      `the ${name} has no figure for ${where}`,
    );
    return {
      series,
      value: readNumber(figure.text, series),
      change: readChange(arrow?.text ?? '', change?.text ?? '', `the ${name}, ${where}`),
    };
  });
}

/**
 * An issue prints the gas use of a group once. The only thing to compare it with is the change
 * against the month before, which needs the issue of that month.
 */
function compareSectors(issue: Omit<Issue, 'checks'>, older: Issue | undefined): Check {
  const { month, sectors } = issue;
  const name = `${formatPeriod(month)}: the gas use by sector changed by the printed percentage`;
  const unit = 'percentage points';
  const before = addMonths(month, -1);
  // Percentages are printed without decimals, and the figures behind them are rounded too.
  const allowed = 0.7;
  if (older?.month !== before) {
    const missing = `${sectors.map(({ series }) => series).join(', ')}: not compared, because the issue of ${formatPeriod(before)} is not among the files. Check them by eye`;
    return {
      name,
      compared: 0,
      difference: 0,
      at: '',
      allowed,
      unit,
      ok: true,
      exceptions: [missing],
    };
  }
  const pairs = sectors.flatMap(({ series, value, change }) => {
    const last = older.sectors.find((sector) => sector.series === series)?.value;
    return last ? [{ at: series, found: (value / last - 1) * 100, expected: change }] : [];
  });
  return compare(name, pairs, allowed, { unit });
}
