// The page "Performance highlights": the month of the issue beside the month before. The issue of
// September 2026 shows it as cards, and later issues as a table with 20 rows.
import { addMonths } from '../../../src/shared/periods.ts';
import type { PdfText } from '../../lib/pdf.ts';
import { expectLayout, readMonth, readNumber } from '../extractor.ts';
import { centreOf, findText, isFigure, linesOf } from './page.ts';

/** The abbreviations that the fact sheet uses. */
export const products = ['PMS', 'AGO', 'ATK', 'LPG'] as const;
export type Product = (typeof products)[number];

/** Undefined for the month before when this issue does not print it. */
export interface Highlight {
  now: number;
  before: number | undefined;
}

/** By name: "crude", "gas", "PMS supply", "PMS domestic", "PMS imports", "PMS stock" and so on. */
export type Highlights = Map<string, Highlight>;

const unitOf = (product: Product) => (product === 'LPG' ? 'KT/D' : 'ML/D');

export function readHighlights(pages: readonly PdfText[][], month: string): Highlights {
  const { texts, title } = findText(
    pages,
    /^[A-Z][a-z]+( 20\d\d)? vs [A-Z][a-z]+ 20\d\d$/,
    'page with the highlights ("<month> vs <month> <year>")',
  );
  const [before = '', now = '', year] = title.text.replace(/( 20\d\d)? vs/, '').split(' ');
  const expected = [addMonths(month, -1), month].map((period) => Number(period.slice(5)));
  expectLayout(
    readMonth(before) === expected[0] &&
      readMonth(now) === expected[1] &&
      year === month.slice(0, 4),
    `the highlights compare "${title.text}", which are not the month of the issue and the one before`,
  );
  const body = texts.filter(({ y }) => y > title.y + 5);
  const header = body.find(({ text }) => text === 'INDICATOR');
  return header ? readTable(body, header, before, now) : readCards(body, before, now);
}

// ---------- The table ----------

/** What a row is called, with the unit that stands beside the name. */
const rowNames: [pattern: RegExp, key: (product: Product) => string][] = [
  [/^Crude Oil Receipts by Domestic Refineries (MB\/D)$/, () => 'crude'],
  [/^Natural Gas Supply (Bcf\/d)$/, () => 'gas'],
  [
    /^(?<product>PMS|AGO|ATK|LPG) (?:Daily )?(?:Supply|Receipts) ([A-Z/]+)$/,
    (name) => `${name} supply`,
  ],
  [/^(?<product>PMS|AGO|ATK|LPG) Stock Sufficiency (Days)$/, (name) => `${name} stock`],
  [/^(?<product>PMS|AGO|ATK|LPG) Consumption ([A-Z/]+)$/, (name) => `${name} consumption`],
];

/** The rows for each product, and the two for crude oil and gas. */
const tableKeys = [
  'crude',
  'gas',
  ...products.flatMap((name) => [`${name} supply`, `${name} stock`, `${name} consumption`]),
  ...['PMS', 'AGO', 'LPG'].flatMap((name) => [`${name} domestic`, `${name} imports`]),
];

function readTable(texts: PdfText[], header: PdfText, before: string, now: string): Highlights {
  const short = (name: string) => name.slice(0, 3).toUpperCase();
  const headings = texts.filter(({ y }) => Math.abs(y - header.y) < 3);
  const [earlier, later] = [before, now].map((name) => {
    const found = headings.find(({ text }) => text === short(name));
    expectLayout(found, `the table with the highlights has no column "${short(name)}"`);
    return centreOf(found);
  });
  const end = texts.find(({ text }) => text === 'Note:')?.y;
  expectLayout(end !== undefined, 'there is no "Note:" under the table with the highlights');
  const body = texts.filter(({ y }) => y > header.y + 3 && y < end);
  const inColumn = (centre = 0) =>
    body.filter((text) => isFigure(text) && Math.abs(centreOf(text) - centre) < 20);

  const highlights: Highlights = new Map();
  let product: string | undefined;
  for (const figure of inColumn(earlier).toSorted((a, b) => a.y - b.y)) {
    const isNear = ({ y }: PdfText, most: number) => Math.abs(y - figure.y) < most;
    const others = inColumn(later).filter((text) => isNear(text, 5));
    // A name may stand on two lines, one above and one below the figures.
    const name = linesOf(
      body.filter((text) => isNear(text, 8) && text.x >= header.x && text.x < figure.x - 5),
    ).join(' ');
    const [other] = others;
    expectLayout(
      other && others.length === 1,
      `the row "${name}" has ${others.length} figures for ${now}, not one`,
    );
    let key: string | undefined;
    const part = /^(?:(Domestic)|Imports?)$/.exec(name);
    if (part) key = `${product} ${part[1] ? 'domestic' : 'imports'}`;
    for (const [pattern, keyOf] of rowNames) {
      const found = pattern.exec(name);
      if (!found) continue;
      const own = found.groups?.product as Product | undefined;
      const unit = found.at(-1);
      const expected = own && !name.includes('Stock') ? unitOf(own) : unit;
      expectLayout(unit === expected, `"${name}" should be in ${expected}`);
      product = own;
      key = keyOf(own ?? 'PMS');
    }
    expectLayout(
      key && tableKeys.includes(key) && !highlights.has(key),
      `the table with the highlights has a row "${name}" that is not known or comes twice`,
    );
    highlights.set(key, {
      now: readNumber(other.text, `${name} in ${now}`),
      before: readNumber(figure.text, `${name} in ${before}`),
    });
  }
  const missing = tableKeys.filter((key) => !highlights.has(key));
  expectLayout(
    !missing.length,
    `the table with the highlights has no row for ${missing.join(', ')}`,
  );
  return highlights;
}

// ---------- The cards ----------

const cardTitles: [title: string, product: Product][] = [
  ['Petrol (PMS)', 'PMS'],
  ['Diesel (AGO)', 'AGO'],
  ['Aviation fuel (ATK)', 'ATK'],
  ['Aviation fuel', 'ATK'],
  ['LPG', 'LPG'],
];

function readCards(texts: PdfText[], before: string, now: string): Highlights {
  const highlights: Highlights = new Map();
  const add = (name: string, later: string | undefined, earlier: string | undefined) =>
    highlights.set(name, {
      now: readNumber(later ?? '', `${name} in ${now}`),
      before: earlier === undefined ? undefined : readNumber(earlier, `${name} in ${before}`),
    });

  const crude = linesOf(texts).find((line) => line.startsWith('Crude oil received by domestic'));
  const [, earlier, later] =
    /^Crude oil received by domestic refineries MB\/D ([A-Za-z]+ [\d.]+) ([\d.]+) /.exec(
      crude ?? '',
    ) ?? [];
  expectLayout(
    earlier !== undefined && earlier.startsWith(`${before} `),
    'the highlights have no table and no card "Crude oil received by domestic refineries MB/D"',
  );
  add('crude', later, earlier.split(' ')[1]);

  /** The lines of a card, which ends where the next one on the same line starts. */
  const readCard = (title: string, subtitle: string): string => {
    const found = texts.filter(
      ({ text, x, y }) =>
        text === title &&
        texts.some(
          (below) => below.text === subtitle && below.x === x && below.y - y < 12 && below.y > y,
        ),
    );
    const [own] = found;
    expectLayout(
      own && found.length === 1,
      `the highlights have no card "${title}", "${subtitle}"`,
    );
    const next = texts
      .filter(({ x, y, size }) => y === own.y && x > own.x + 100 && size >= 9)
      .map(({ x }) => x);
    const isInside = ({ x, y }: PdfText) =>
      x > own.x - 40 && x < Math.min(...next) - 40 && y > own.y + 20 && y < own.y + 75;
    return linesOf(texts.filter(isInside)).join(' ');
  };
  // An arrow and a percentage.
  const change = '\\S <?\\d+%';
  const figure = '(\\d+(?:\\.\\d+)?)';
  const addSmall = (name: string, title: string, subtitle: string) => {
    const card = readCard(title, subtitle);
    const found = new RegExp(`^${figure} ${change} ${before} ${figure}$`).exec(card);
    expectLayout(found, `the card "${title}", "${subtitle}" says "${card}"`);
    add(name, found[1], found[2]);
  };

  for (const [title, product] of cardTitles) {
    const isSmall = title === 'Aviation fuel';
    if (!isSmall) {
      const subtitle = `Daily receipt · ${unitOf(product)}`;
      const card = readCard(title, subtitle);
      const parts = `Domestic ${figure} ${change} Import ${figure} ${change}`;
      const pattern = `^${figure} ${now} ${before} ${figure}${product === 'ATK' ? '' : ` ${parts}`}$`;
      const found = new RegExp(pattern).exec(card);
      expectLayout(found, `the card "${title}", "${subtitle}" says "${card}"`);
      add(`${product} supply`, found[1], found[2]);
      if (product !== 'ATK') {
        add(`${product} domestic`, found[3], undefined);
        add(`${product} imports`, found[4], undefined);
      }
    }
    if (product === 'PMS' || product === 'AGO')
      addSmall(`${product} stock`, title, 'days of stock');
    if (title !== 'Aviation fuel (ATK)') addSmall(`${product} consumption`, title, unitOf(product));
  }
  addSmall('gas', 'Gas supply', 'Bcf/d, incl. NLNG');
  return highlights;
}
