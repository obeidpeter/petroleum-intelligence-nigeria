import type { Block } from '../../src/assistant/contract.ts';
import { formatPeriod } from '../../src/shared/periods.ts';
import type { PublishedObservation } from '../../src/shared/types.ts';
import { headlineQuantity } from '../../src/shared/units.ts';

type Stat = Partial<Extract<Block, { type: 'stat' }>>;

/** An answer of the first or the new assistant, before its form has been checked. */
interface AnyAnswer {
  title?: string;
  kind?: string;
  /** The first assistant. */
  metric?: string;
  periods?: string[];
  lines?: unknown;
  /** The new assistant. */
  query?: { measures?: string[]; periods?: string[] };
  blocks?: unknown;
}

/** Returns what is wrong with the answer to a question about one month of one series. */
export function gradeAnswer(
  answer: AnyAnswer,
  series: { id: string; unit: string },
  { period, value }: PublishedObservation,
): string | undefined {
  const title = `The answer is "${answer.title ?? ''}"`;
  if (answer.kind !== undefined && answer.kind !== 'answer') return `${title} (${answer.kind}).`;
  const measures = answer.query?.measures ?? [answer.metric];
  const periods = answer.query?.periods ?? answer.periods ?? [];
  if (String(measures) !== series.id) return `${title}, about another series.`;
  if (String(periods) !== period) return `${title}, about ${String(periods) || 'no month'}.`;

  const { lines = [], blocks = [] } = answer;
  if (!isListOfObjects(lines) || !isListOfObjects(blocks))
    return `${title}, but it has an unexpected form.`;

  const month = formatPeriod(period);
  const stats: Stat[] = blocks.filter((block) => block['type'] === 'stat');
  if (stats.length) {
    const only = stats.length === 1 && stats[0]?.period === undefined ? stats[0] : undefined;
    const stat = stats.find((item) => item.period === period) ?? only;
    if (!stat) return `${title}, without a figure for ${month}.`;
    const headline = headlineQuantity({ value, unit: series.unit }, period);
    const right =
      (stat.unit === series.unit && isClose(stat.value, value, 2)) ||
      (stat.unit === headline.unit && isClose(stat.value, headline.value, 3));
    return right ? undefined : `${title}, with ${String(stat.value)} ${stat.unit} for ${month}.`;
  }

  // In a sentence, the first figure in the unit of the series after the month belongs to it.
  const unit = series.unit.replace(/[^\w\s]/g, '\\$&');
  const figureInUnit = new RegExp(`(-?\\d[\\d,]*(?:\\.\\d+)?)\\s*${unit}(?![\\w/])`);
  for (const { text } of [...lines, ...blocks]) {
    if (typeof text !== 'string' || !text.includes(month)) continue;
    const figure = figureInUnit.exec(text.slice(text.indexOf(month) + month.length))?.[1];
    if (figure === undefined) continue;
    if (isClose(Number(figure.replaceAll(',', '')), value, 2)) return undefined;
    return `${title}, with ${figure} ${series.unit} for ${month}.`;
  }
  return `${title}, without that figure in ${series.unit}.`;
}

const isListOfObjects = (value: unknown): value is Record<string, unknown>[] =>
  Array.isArray(value) && value.every((item) => item !== null && typeof item === 'object');

/** Equal when both are shown with this many decimals. The margin covers binary fractions. */
const isClose = (figure: number | undefined, value: number, digits: number): boolean =>
  typeof figure === 'number' && Math.abs(figure - value) <= 0.5 * 10 ** -digits + 1e-9;
