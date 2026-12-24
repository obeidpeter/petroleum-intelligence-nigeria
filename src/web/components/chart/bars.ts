// Bars for parts of a total, such as where the gas of a month went, and for counts of years.
import { statusWords } from '../../../shared/coverage.ts';
import { formatNumber, formatQuantity, formatShare } from '../../../shared/format.ts';
import { withoutNoise, type MonthStatus } from '../../../shared/measures.ts';
import type { LineNumber } from '../line-key/lines.ts';
import { citeAll, type ChartSource } from './citing.ts';
import { text, wrapText, type Shape, type TextWidth } from './drawing.ts';

export interface Bar {
  /** Different for every bar: "Gas flared", "2025", "2030 to 2034". */
  name: string;
  /** Not below zero. Null when there is none. */
  value: number | null;
  /** A provisional bar is open. "reported" when left out. */
  status?: MonthStatus;
  /** What else a reader has to know about it: "January to November". */
  note?: string;
  /** The figure in the unit that the publisher prints. See `printed` of the data. */
  printed?: number;
  /** The line of the measure, so that it has the same colour as in the charts. */
  line?: LineNumber;
}

export interface BarsData {
  /** What the bars show, with the month or the years. */
  title: string;
  /** What each bar stands for: "Year". */
  of: string;
  /** "Bscf/d", or what is counted: "licences". */
  unit: string;
  digits: number;
  /** The unit of the publisher when the bars have another one. Its figures stand below in small type. */
  printed?: { unit: string; digits: number };
  bars: readonly Bar[];
  /** What the bars are parts of. Then each has a share, and what is left over is said. */
  total?: Pick<Bar, 'name' | 'status' | 'printed'> & { value: number };
  /** What the parts leave over or have too much. See restOf(). */
  rest?: Pick<Bar, 'name' | 'printed'> & { value: number };
}

/** The bars with everything a table, an image and a file say about them. */
export interface ShownBar extends Bar {
  /** Of the longest bar, from 0 to 1. */
  length: number;
  /** The number, or why there is none. */
  figure: string;
  /** "68,482.84 MMSCF": the figure of the publisher, when it has another unit. */
  below?: string;
  /** Of the total, when there is one. */
  share?: string;
  /** Every word that belongs to it: the note, and the status unless noteOnStatus() says it. */
  words: string;
  kind: 'bar' | 'rest' | 'total';
}

/** The status that every bar with a figure has, and the total too. */
function commonStatus({ bars, total }: BarsData): MonthStatus | undefined {
  const all = [...bars, ...(total ? [total] : [])].filter(({ value }) => value !== null);
  const [first, ...others] = new Set(all.map(({ status = 'reported' }) => status));
  return others.length ? undefined : first;
}

/** One sentence on how final the figures are, when a reader has to know. */
export function noteOnStatus(data: BarsData): string | undefined {
  if (commonStatus(data) === 'provisional')
    return 'All figures are provisional and can still change.';
  return data.bars.some(({ status }) => status === 'provisional')
    ? 'An open bar is provisional and can still change.'
    : undefined;
}

export function showBars(data: BarsData): ShownBar[] {
  const { bars, digits, printed, total, rest } = data;
  const common = commonStatus(data);
  const longest = Math.max(0, ...bars.map(({ value }) => value ?? 0));
  const show = (bar: Bar, kind: ShownBar['kind']): ShownBar => {
    const { value, status = value === null ? 'missing' : 'reported', note } = bar;
    const isPlain = value === null || status === 'reported' || status === common;
    return {
      ...{ ...bar, kind },
      words: [note, isPlain ? '' : statusWords[status]].filter(Boolean).join(', '),
      length: kind === 'bar' && value && longest ? value / longest : 0,
      figure: value === null ? statusWords[status] : formatNumber(value, digits),
      ...(printed && bar.printed !== undefined
        ? { below: formatQuantity(bar.printed, printed.unit, printed.digits) }
        : {}),
      ...(total?.value && value !== null
        ? { share: formatShare((value / total.value) * 100) }
        : {}),
    };
  };
  return [
    ...bars.map((bar) => show(bar, 'bar')),
    ...(rest ? [show(rest, 'rest')] : []),
    ...(total ? [show(total, 'total')] : []),
  ];
}

/**
 * What the parts of a total leave over. A publisher rounds every figure by itself, so up to half of
 * the last digit for each figure is only that. More has another reason, which the name then does
 * not claim to know. Undefined when the parts make up the total.
 */
export function restOf(
  parts: readonly number[],
  total: number,
  digits: number,
): { name: string; value: number } | undefined {
  const value = withoutNoise(
    Number((total - parts.reduce((sum, part) => sum + part, 0)).toFixed(digits + 4)),
  );
  if (Math.abs(value) < 0.05 / 10 ** digits) return undefined;
  const rounding = ((parts.length + 1) / 2) * 10 ** -digits;
  if (Math.abs(value) <= rounding * (1 + 1e-9))
    return { name: 'Left over by the publisher’s rounding', value };
  return {
    name: value > 0 ? 'In the total and in none of the parts' : 'In the parts and not in the total',
    value,
  };
}

/** The bars as shapes, for an image. */
export function planBars(
  bars: readonly ShownBar[],
  { width, rem, textWidth }: { width: number; rem: number; textWidth: TextWidth },
): { shapes: Shape[]; height: number } {
  const lines = bars.map(({ name, words }) =>
    wrapText(words ? `${name}, ${words}` : name, width * 0.32, textWidth, 3),
  );
  const names = Math.max(0, ...lines.flat().map((line) => textWidth(line)));
  const widest = (of: (bar: ShownBar) => string) =>
    Math.max(0, ...bars.map((bar) => textWidth(of(bar), true)));
  const shares = widest(({ share = '' }) => share);
  const figures = widest(({ figure }) => figure);
  const gap = 16 * rem;
  const right = width - (shares ? shares + gap : 0);
  const room = right - figures - names - 2 * gap;
  const shapes: Shape[] = [];
  let y = 0;
  bars.forEach(({ kind, length, line, status, figure, share }, index) => {
    const own = lines[index] ?? [];
    const strong = kind === 'total';
    const baseline = y + 16 * rem;
    own.forEach((words, row) =>
      shapes.push(text([0, baseline + row * 16 * rem], words, { strong })),
    );
    if (length > 0)
      shapes.push({
        kind: 'block',
        at: [names + gap, y + 5 * rem],
        width: Math.max(1, room * length),
        height: 13 * rem,
        open: status === 'provisional',
        line: line ?? 1,
      });
    shapes.push(text([right, baseline], figure, { anchor: 'end', strong }));
    if (share) shapes.push(text([width, baseline], share, { anchor: 'end', strong }));
    y += (10 + own.length * 16) * rem;
  });
  return { shapes, height: y };
}

/** The bars as rows of a file. */
export function toBarRows(data: BarsData, sources: readonly ChartSource[]): unknown[][] {
  const { of, unit, printed, total } = data;
  const source = citeAll(sources).join(' ');
  return [
    [
      ...[of, unit, ...(printed ? [printed.unit] : []), ...(total ? ['Share, %'] : [])],
      ...['Status', 'Note', 'Source'],
    ],
    ...showBars(data).map(
      ({ name, value, status = value === null ? 'missing' : 'reported', note, kind, ...bar }) => [
        name,
        // Two more digits than the page shows. The figure of the publisher stands beside it.
        value === null || !printed ? value : Number(value.toFixed(data.digits + 2)),
        ...(printed ? [bar.printed ?? null] : []),
        ...(total
          ? [value === null ? null : Number(((value / total.value) * 100).toFixed(2))]
          : []),
        kind === 'rest' ? 'calculated' : statusWords[status],
        note,
        source,
      ],
    ),
  ];
}
