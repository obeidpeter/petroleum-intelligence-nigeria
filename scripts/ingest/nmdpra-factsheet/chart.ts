// The bar charts, which show 13 months. The figures are texts beside or inside the bars, so where a
// text stands tells its month, and its height on the axis tells which part of the bar it names.
import { formatPeriod, parsePeriod, periodRange } from '../../../src/shared/periods.ts';
import type { PdfText } from '../../lib/pdf.ts';
import { rowsOf } from '../../lib/pdf.ts';
import { expectLayout, readMonth, readNumber } from '../extractor.ts';
import { centreOf, findText, isFigure, linesOf } from './page.ts';

export interface ChartLayout {
  /** For messages: "petrol receipts". */
  name: string;
  /** The title, alone on its line. */
  title: RegExp;
  /** The unit, which stands in the title or in the line below it. */
  unit: RegExp;
  /** The first and the last month of the chart. */
  from: string;
  to: string;
  /** False for bars in one piece. */
  hasParts: boolean;
}

export interface Bar {
  period: string;
  total: number;
  /** The lower and the upper part. Undefined when a part is too small to carry a figure. */
  lower: number | undefined;
  upper: number | undefined;
}

/** In points. Texts stand within one of the place that the axis gives. */
const tolerance = 3;

export function readChart(pages: readonly PdfText[][], layout: ChartLayout): Bar[] {
  const { name, unit, from, to, hasParts } = layout;
  const where = `the chart of ${name}`;
  const { texts, title } = findText(pages, layout.title, `chart of ${name}`);
  const below = texts.filter(({ y }) => y > title.y);
  const start = linesOf([title, ...below.filter(({ y }) => y < title.y + 15)]).join(' ');
  expectLayout(unit.test(start), `${where} is not in the expected unit: "${start}"`);
  const periods = periodRange(from, to);

  // The names of the months stand below the bars, and the years below them.
  const rows = rowsOf(below);
  const fewest = Math.min(4, periods.length);
  const at = rows.findIndex((row) => row.filter(({ text }) => readMonth(text)).length >= fewest);
  const axis = (rows[at] ?? []).filter(({ text }) => readMonth(text));
  const [first] = axis;
  expectLayout(first, `${where} has no months below it`);
  expectLayout(
    axis.length === periods.length &&
      axis.every(({ text }, index) => readMonth(text) === Number(periods[index]?.slice(5))),
    `${where} should show ${formatPeriod(from)} to ${formatPeriod(to)}, and shows ${axis.map(({ text }) => text).join(' ')}`,
  );
  const centres = axis.map(centreOf);
  // One month alone, as in the gas chart of January, has no neighbour to measure the distance to.
  const slot = ((centres.at(-1) ?? 0) - (centres[0] ?? 0)) / (centres.length - 1) || 30;
  const monthAt = (text: PdfText) =>
    centres.findIndex((centre) => Math.abs(centre - centreOf(text)) < slot / 4);
  const years = (rows[at + 1] ?? []).filter(({ text }) => /^20\d\d$/.test(text));
  const expectedYears = periods.flatMap((period, index) => {
    const { year, month } = parsePeriod(period);
    return index === 0 || month === 1 ? [`${year} under ${index}`] : [];
  });
  expectLayout(
    years.map((text) => `${text.text} under ${monthAt(text)}`).join() === expectedYears.join(),
    `${where} should start in ${formatPeriod(from)}, and the years below it are ${years.map(({ text }) => text).join(' ') || 'missing'}`,
  );

  // The figures of the axis stand left of the bars. Zero is the lowest.
  const bottom = first.y;
  const left = (centres[0] ?? 0) - slot / 2;
  const inPlot = below.filter(({ y, x }) => y < bottom - 3 && x > title.x - 25);
  const zero = inPlot.findLast(({ text, x, width }) => text === '0' && x + width < left);
  expectLayout(zero, `${where} has no axis that starts at 0`);
  const ticks = inPlot.filter(
    (text) => isFigure(text) && Math.abs(text.x + text.width - zero.x - zero.width) < 3,
  );
  const top = ticks.reduce((highest, text) => (text.y < highest.y ? text : highest), zero);
  const scale = (zero.y - top.y) / Number(top.text);
  const heightOf = (value: number) => zero.y - value * scale;
  expectLayout(
    ticks.length > 3 && ticks.every(({ text, y }) => Math.abs(heightOf(Number(text)) - y) < 1),
    `${where} has an axis that is not even`,
  );

  // What stands right of the last bar is the name of a line, such as the average.
  const right = (centres.at(-1) ?? 0) + slot / 2;
  const labels = inPlot.filter(
    (text) => text.y > top.y - 5 && centreOf(text) > left && centreOf(text) < right,
  );
  for (const text of labels)
    expectLayout(
      isFigure(text) && monthAt(text) >= 0,
      `${where} has "${text.text}" among the bars, which is not the figure of a month`,
    );

  return periods.map((period, index) => {
    const at = `${name} in ${period}`;
    const [highest, ...inside] = labels
      .filter((text) => monthAt(text) === index)
      .toSorted((a, b) => a.y - b.y);
    expectLayout(highest, `${where} has no figure for ${formatPeriod(period)}`);
    const total = readNumber(highest.text, at);
    const isAt = ({ y }: PdfText, value: number, above = 0) =>
      Math.abs(heightOf(value) - above - y) < tolerance + 0.05 * scale;
    // The total stands on the bar, and the figure of a part in the middle of the part.
    expectLayout(
      isAt(highest, total, 8) && inside.length <= (hasParts ? 2 : 0),
      `${where} has figures for ${formatPeriod(period)} that do not fit the bar`,
    );
    const values = inside.map((text) => ({ text, value: readNumber(text.text, at) }));
    const [lower, upper] = [values.at(-1), values.at(-2)];
    const base = lower?.value ?? 0;
    if (lower && isAt(lower.text, base / 2) && (!upper || isAt(upper.text, base + upper.value / 2)))
      return { period, total, lower: lower.value, upper: upper?.value };
    // Only the upper part is large enough for a figure.
    expectLayout(
      !lower || (!upper && isAt(lower.text, total - base / 2)),
      `${where} has figures for ${formatPeriod(period)} that do not fit the parts of the bar`,
    );
    return { period, total, lower: undefined, upper: lower?.value };
  });
}
