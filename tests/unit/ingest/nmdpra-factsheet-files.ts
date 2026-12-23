// Writes a small fact sheet in the two layouts of the publisher, with made-up figures.
import { makePdf, type PrintedText } from '../../fixtures/pdf.ts';
import {
  addMonths,
  monthsBetween,
  daysInMonth,
  formatPeriod,
  periodRange,
} from '../../../src/shared/periods.ts';

export type Style = 'cards' | 'table';

export interface FactSheet {
  month: string;
  style: Style;
  edit?: Edit;
}

/** Changes a text before the file is written, or takes it out. The cover is page 1. */
export type Edit = (text: PrintedText, page: number) => PrintedText | PrintedText[] | undefined;

/** A figure for each of the 13 months, from its place in the list. The newest month is 12. */
export const figures = {
  crude: (at: number) => 0.6 + at / 100,
  'PMS domestic': (at: number) => 20 + at,
  'PMS imports': (at: number) => 12 + (at % 5) * 2,
  'PMS inland': (at: number) => 15 + at / 2,
  'PMS marine': (at: number) => 3 + at / 10,
  'PMS consumption': (at: number) => 40 + at,
  'AGO domestic': (at: number) => 8 + at / 2,
  'AGO imports': (at: number) => (at === 5 ? 0.4 : 5),
  'AGO stock': (at: number) => 35 + at,
  'AGO consumption': (at: number) => 12 + at / 10,
  'ATK supply': (at: number) => 2 + at / 10,
  'ATK stock': (at: number) => 60 + at,
  'ATK consumption': (at: number) => 2.5 + at / 10,
  'LPG domestic': (at: number) => 3 + at / 10,
  'LPG imports': () => 1.5,
  'LPG stock': (at: number) => 10 + at / 10,
  'LPG consumption': (at: number) => 4 + at / 10,
  'gas domestic': (at: number) => 2 + at / 100,
  'gas exports': (at: number) => 2.8 + at / 50,
};
type Figure = keyof typeof figures;

const totals: Record<string, [Figure, Figure]> = {
  'PMS supply': ['PMS domestic', 'PMS imports'],
  'AGO supply': ['AGO domestic', 'AGO imports'],
  'LPG supply': ['LPG domestic', 'LPG imports'],
  'PMS stock': ['PMS inland', 'PMS marine'],
  gas: ['gas domestic', 'gas exports'],
};
/** The figure as the fact sheet prints it. */
export function print(name: string, at: number): string {
  const digits = name === 'crude' || name === 'gas' ? 3 : name.startsWith('gas') ? 2 : 1;
  const parts = totals[name] ?? [name as Figure];
  return parts.reduce((sum, part) => sum + figures[part](at), 0).toFixed(digits);
}

/** The gas use by sector in November 2026. Each group gets 0.02 more every month. */
const sectors = { power: 0.512, commercial: 0.623, industry: 0.534 };
/** The figure of the month, and the change against the month before without its sign. */
function printSector(name: keyof typeof sectors, month: string): [string, string] {
  const now = sectors[name] + 0.02 * monthsBetween('2026-11', month);
  return [now.toFixed(3), `${Math.round((0.02 / (now - 0.02)) * 100)}%`];
}

// ---------- Texts ----------

const at = (text: string, x: number, y: number, size = 9): PrintedText => ({ text, x, y, size });
/** Half of the width of an average text in this font. */
const centred = (text: string, x: number, y: number, size = 9) =>
  at(text, x - text.length * size * 0.26, y, size);

interface Chart {
  title: string;
  subtitle: string;
  /** Where the title stands. The chart is 260 points high. */
  top: number;
  name: string;
  months: string[];
  /** The figure at the top of the axis. */
  highest: number;
  /** The total and the two parts, when they are not those of `name`. */
  bar?: (own: number, month: string) => [string, string, string];
}

function drawChart({ title, subtitle, top, name, months, highest, bar }: Chart): PrintedText[] {
  const zero = top + 230;
  const scale = 180 / highest;
  const x = (index: number) => 95 + index * 34.5;
  const first = 13 - months.length;
  const [lower, upper] = totals[name] ?? [];
  const bars = months.flatMap((month, index): PrintedText[] => {
    const own = index + first;
    const [total, low, high] = bar?.(own, month) ?? [
      print(name, own),
      ...([lower, upper].map((part) => (part ? print(part, own) : '')) as [string, string]),
    ];
    const label = (text: string, middle: number, size = 9) =>
      centred(text, x(index), zero - middle * scale, size);
    return [
      // The September issue prints the totals twice.
      label(total, Number(total) + 8 / scale),
      label(total, Number(total) + 8 / scale),
      ...(low ? [label(low, Number(low) / 2, 8)] : []),
      // A part that is too small has no figure.
      ...(Number(high) >= 1 ? [label(high, Number(low) + Number(high) / 2, 8)] : []),
    ];
  });
  return [
    at(title, 71, top, 10.9),
    at(subtitle, 71, top + 12, 7.1),
    ...Array.from({ length: 6 }, (_, tick) => {
      const text = String((highest / 5) * tick);
      return at(text, 72 - text.replace('.', '').length * 5, zero - (180 / 5) * tick);
    }),
    ...bars,
    // The average stands beside the last bar.
    centred('30.5', x(months.length - 1) + 40, zero - 90),
    ...months.map((month, index) =>
      centred(formatPeriod(month, 'short').slice(0, 3), x(index), zero + 11),
    ),
    ...months.flatMap((month, index) =>
      index === 0 || month.endsWith('-01') ? [centred(month.slice(0, 4), x(index), zero + 22)] : [],
    ),
  ];
}

const short = (month: string) => formatPeriod(month, 'short').slice(0, 3).toUpperCase();

function drawTable(before: string, now: string): PrintedText[] {
  const rows: [label: string, unit: string, name: string][] = [
    ['PMS Daily Receipts', 'ML/D', 'PMS supply'],
    ['Domestic', '', 'PMS domestic'],
    ['Imports', '', 'PMS imports'],
    ['AGO Daily Receipts', 'ML/D', 'AGO supply'],
    ['Domestic', '', 'AGO domestic'],
    ['Import', '', 'AGO imports'],
    ['LPG Daily Receipts', 'KT/D', 'LPG supply'],
    ['Domestic', '', 'LPG domestic'],
    ['Import', '', 'LPG imports'],
    ['ATK Daily Receipts', 'ML/D', 'ATK supply'],
    ...['PMS', 'AGO', 'ATK', 'LPG'].map((product): [string, string, string] => [
      `${product} Stock Sufficiency`,
      'Days',
      `${product} stock`,
    ]),
    ...['PMS', 'AGO', 'ATK', 'LPG'].map((product): [string, string, string] => [
      `${product} Consumption`,
      product === 'LPG' ? 'KT/D' : 'ML/D',
      `${product} consumption`,
    ]),
    ['Natural Gas Supply', 'Bcf/d', 'gas'],
  ];
  const cells = (name: string, y: number) => [
    centred(print(name, 11), 326, y),
    centred(print(name, 12), 374, y + 1, 11.6),
    at('^', 516, y),
    at('14%', 526, y),
  ];
  return [
    at('INDICATOR', 114, 150, 7),
    centred(before.slice(0, 3).toUpperCase(), 326, 150, 7),
    centred(now.slice(0, 3).toUpperCase(), 374, 150, 7),
    at(`${before.slice(0, 3)} VS ${now.slice(0, 3)}`.toUpperCase(), 398, 150, 7),
    at('CHANGE', 513, 150, 7),
    at('Crude Oil Receipts by Domestic', 131, 172),
    // The letters "fi" are a text of their own in some issues.
    at('Re', 131, 183),
    at('fi', 131 + 11.5, 183),
    at('neries', 131 + 11.5 + 4.5, 183),
    at('MB/D', 179, 183, 7),
    ...cells('crude', 177.5),
    // The heading of the rows on the left is no part of their names.
    at('PRODUCTS', 44, 210, 7),
    ...rows.flatMap(([label, unit, name], index) => {
      const y = 208 + index * 26;
      return [at(label, 134, y), ...(unit ? [at(unit, 246, y, 7)] : []), ...cells(name, y + 1)];
    }),
    at('Note:', 58, 740, 8),
    at('1. Product receipts are volumes received into the depots.', 82, 740, 8),
  ];
}

function drawCards(before: string, now: string): PrintedText[] {
  const small = (title: string, unit: string, name: string, x: number, y: number) => [
    at(title, x, y),
    at(unit, x, y + 9, 7.5),
    at(print(name, 12), x - 28, y + 33, 18),
    at('^', x + 22, y + 33),
    at('4%', x + 32, y + 33),
    at(before, x - 28, y + 46.5, 8),
    at(print(name, 11), x + 10, y + 46.5, 8),
  ];
  const receipts = (title: string, product: string, x: number, y: number, hasParts = true) => [
    at(title, x, y, 9.4),
    at(`Daily receipt · ${product === 'LPG' ? 'KT/D' : 'ML/D'}`, x, y + 9.75, 7.9),
    at('^', x + 173, y + 4.5),
    at('23%', x + 184, y + 4.5),
    at(print(`${product} supply`, 12), x - 32, y + 37.5, 21),
    at(now, x + 15, y + 37.5, 8),
    at(before, x + 158, y + 37.5, 8),
    at(print(`${product} supply`, 11), x + 200, y + 37.5, 8),
    ...(hasParts
      ? [
          at('Domestic', x - 22, y + 69, 8),
          at(print(`${product} domestic`, 12), x + 18, y + 69, 8),
          at('^', x + 48, y + 69, 8),
          at('21%', x + 58, y + 69, 8),
          at('Import', x + 115, y + 69, 8),
          at(print(`${product} imports`, 12), x + 144, y + 69, 8),
          at('^', x + 173, y + 69, 8),
          at('30%', x + 184, y + 69, 8),
        ]
      : []),
  ];
  return [
    at('Crude oil received by domestic refineries', 77, 159, 9.75),
    at('MB/D', 282, 159, 8),
    at(before, 393, 159, 8),
    at(print('crude', 11), 433, 159, 8),
    at(print('crude', 12), 463, 162, 19),
    at('^', 524, 159, 8),
    at('9%', 534, 159, 8),
    ...receipts('Petrol (PMS)', 'PMS', 73, 205),
    ...receipts('Diesel (AGO)', 'AGO', 344, 205),
    ...receipts('LPG', 'LPG', 73, 316),
    ...receipts('Aviation fuel (ATK)', 'ATK', 344, 316, false),
    ...small('Gas supply', 'Bcf/d, incl. NLNG', 'gas', 68, 460),
    ...small('Petrol (PMS)', 'days of stock', 'PMS stock', 252, 460),
    ...small('Diesel (AGO)', 'days of stock', 'AGO stock', 431, 460),
    at('PRODUCT CONSUMPTION', 55, 556),
    ...small('Petrol (PMS)', 'ML/D', 'PMS consumption', 68, 590),
    ...small('Diesel (AGO)', 'ML/D', 'AGO consumption', 203, 590),
    ...small('Aviation fuel', 'ML/D', 'ATK consumption', 339, 590),
    ...small('LPG', 'KT/D', 'LPG consumption', 474, 590),
  ];
}

// ---------- The file ----------

export function makeFactSheet({ month, style, edit }: FactSheet): Buffer {
  const last = addMonths(month, -1);
  const [now = '', year = ''] = formatPeriod(month).split(' ');
  const [before = ''] = formatPeriod(last).split(' ');
  const months = periodRange(addMonths(month, -12), month);
  const isTable = style === 'table';
  const range = `${short(months[0] ?? '')} ${Number(year) - 1} - ${short(month)} ${year}`;
  const receipts = (code: string, name: string, unit: string, product: string) =>
    isTable
      ? {
          title: `Monthly receipts of ${name} (${product})`,
          subtitle: `${product} RECEIPTS: MONTHLY IMPORT VS DOMESTIC (${unit}/DAY) · ${range}`,
        }
      : {
          title: `${code} receipts: monthly import vs domestic`,
          subtitle: `${unit.replace('KILOTONS', 'KILOTONNES')} PER DAY · ${range}`,
        };
  const four = (
    names: [string, string, string, string],
    values: string[],
    y: number,
    size: number,
    unit: (index: number) => string,
  ) =>
    names.flatMap((name, index) => [
      at(name, 74 + index * 132, y, 8),
      at(values[index] ?? '', 74 + index * 132, y + 17, size),
      at(unit(index), 118 + index * 132, y + 17, 8),
    ]);
  const products = ['PMS', 'AGO', 'ATK', 'LPG'];
  const latest = (part: string) => products.map((product) => print(`${product} ${part}`, 12));
  const year13 = { months, top: 0 };
  const gas = periodRange(`${year}-01`, month);

  const inner: PrintedText[][] = [
    [
      at('Performance highlights', 57, 86, 18),
      at(`${before} vs ${now} ${year}`, 436, 86, 9.4),
      ...(isTable ? drawTable(before, now) : drawCards(before, now)),
    ],
    [
      at(`Daily average receipts of key petroleum products, ${now} ${year}`, 30, 100, 10),
      ...four(
        ['PETROL (PMS)', 'DIESEL (AGO)', 'AVIATION FUEL', 'LPG'],
        latest('supply'),
        140,
        17,
        (index) => (index === 3 ? 'KT/D' : 'ML/D'),
      ),
      ...drawChart({
        ...year13,
        ...receipts('PMS', 'Premium Motor Spirit', 'MILLION LITRES', 'PMS'),
        top: 210,
        name: 'PMS supply',
        highest: 80,
      }),
    ],
    [
      ...drawChart({
        ...year13,
        ...receipts('AGO', 'Automotive Gas Oil', 'MILLION LITRES', 'AGO'),
        top: 90,
        name: 'AGO supply',
        highest: 30,
      }),
      ...drawChart({
        ...year13,
        title: isTable
          ? 'Monthly receipts of Aviation Turbine Kerosene (ATK)'
          : 'ATK domestic receipts',
        subtitle: isTable
          ? `ATK DOMESTIC RECEIPTS (MILLION LITRES/DAY) · ${range}`
          : `MILLION LITRES PER DAY · ${range}`,
        top: 450,
        name: 'ATK supply',
        highest: 5,
      }),
    ],
    drawChart({
      ...year13,
      ...receipts('LPG', 'Liquefied Petroleum Gas', 'KILOTONS', 'LPG'),
      top: 90,
      name: 'LPG supply',
      highest: 10,
    }),
    [
      at(`AVERAGE DAILY STOCK SUFFICIENCY, INCLUSIVE OF DPRP STOCK · ${now} ${year}`, 66, 100, 7),
      ...four(
        ['Petrol', 'Diesel', 'Aviation fuel', isTable ? 'LPG' : 'Cooking gas'],
        latest('stock'),
        152,
        17,
        () => 'days',
      ),
      ...drawChart({
        ...year13,
        title: 'Trends in PMS days sufficiency',
        subtitle: `INLAND VS MARINE STOCK DAYS · ${range}`,
        top: 366,
        name: 'PMS stock',
        highest: 40,
      }),
    ],
    [
      at('AGAINST DAILY DEMAND BENCHMARKS · CONSUMPTION AS SHARE OF BENCHMARK', 66, 100, 7),
      ...four(
        ['Petrol', 'Diesel', 'Aviation fuel', 'LPG'],
        latest('consumption'),
        152,
        8,
        (index) => `of ${['50.0', '14.0', '3.0', '3.9'][index]} ${index === 3 ? 'KT/D' : 'ML/D'}`,
      ).map((text) => (text.text.startsWith('of ') ? { ...text, x: text.x - 20 } : text)),
      ...drawChart({
        ...year13,
        title: `Average daily consumption of PMS${isTable ? ' per month' : ''}`,
        subtitle: isTable
          ? `AVERAGE DAILY CONSUMPTION OF PMS (ML/D) · ${range}`
          : `MILLION LITRES PER DAY · ${range}`,
        top: 346,
        name: 'PMS consumption',
        highest: 80,
      }),
    ],
    [
      ...drawChart({
        title: isTable
          ? `Natural Gas utilisation in Nigeria (Bcf/d): Jan - ${now.slice(0, 3)}, ${year}`
          : 'Natural gas utilisation in Nigeria',
        subtitle: isTable
          ? 'TOTAL GAS SUPPLIED (DAILY AVERAGE)'
          : `BILLION CUBIC FEET PER DAY · JAN - ${short(month)} ${year}`,
        top: 90,
        name: 'gas',
        months: gas,
        highest: 10,
      }),
    ],
    [
      at(isTable ? 'Sectoral Gas Utilisation' : 'Sectoral gas utilisation', 71, 367, 10.9),
      at(`DAILY AVERAGE · BCF/D · VS ${before.toUpperCase()}`, 71, 379, 7),
      at('Gas Export', 343, 367, 10.9),
      ...[
        [isTable ? 'Gas-to-Power' : 'Gas-to-power', ...printSector('power', month)],
        ['Gas to commercial', ...printSector('commercial', month)],
        [
          isTable ? 'Gas Based Industries' : 'Gas-based industries',
          ...printSector('industry', month),
        ],
      ].flatMap(([name = '', value = '', change = ''], index) => [
        at(name, 68, 406 + index * 24),
        at(value, 200, 406.8 + index * 24, 10.9),
        at('^', 250, 405.5 + index * 24),
        at(change, 261, 405.5 + index * 24),
      ]),
    ],
    drawChart({
      title: isTable
        ? 'Crude Oil Received by Domestic Refineries'
        : 'Crude receipt by refineries: domestic and import',
      subtitle: `${isTable ? 'CRUDE RECEIPT BY REFINERIES: DOMESTIC AND IMPORT (MB)' : 'MILLION BARRELS PER MONTH'} · JAN - ${short(month)} ${year}`,
      top: 90,
      name: 'crude',
      months: gas,
      highest: 25,
      // The chart has the barrels of the whole month.
      bar: (own, period) => {
        const total = figures.crude(own) * daysInMonth(period);
        return [total.toFixed(2), (total * 0.8).toFixed(2), (total * 0.2).toFixed(2)];
      },
    }),
  ];
  const cover = [
    at('Fact Sheet', 39, 262, 20),
    at(
      `This factsheet presents key statistics for 1-${daysInMonth(month)} ${now} ${year}.`,
      39,
      809,
      8,
    ),
  ];
  const pages = [
    cover,
    ...inner.map((texts) => [
      at('Midstream and Downstream Statistics:', 39, 45.75),
      at(`${now} ${year}`, 252, 45),
      ...texts,
    ]),
    [at('www.publisher.example', 200, 400)],
  ];
  const edited = pages.map((texts, index) =>
    texts.flatMap((text) => (edit ? (edit(text, index + 1) ?? []) : text)),
  );
  return makePdf(edited, { width: 596, height: 842 });
}
