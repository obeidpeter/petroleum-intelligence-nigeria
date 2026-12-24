// Grades the answer of a published site to a question about one month of one series. It goes by the
// form of the answer alone, so it notices a mistake wherever the assistant makes it.
import type { AskResponse, Block, Citation } from '../../src/assistant/contract.ts';
import { formatPeriod } from '../../src/shared/periods.ts';
import { headlineQuantity } from '../../src/shared/units.ts';

/** What the answer should say. */
export interface PublishedFigure {
  /** The id of the series. */
  series: string;
  /** A month as YYYY-MM. */
  period: string;
  value: number;
  unit: string;
  /** The address of the source. */
  source: string;
}

type Stat = Partial<Extract<Block, { type: 'stat' }>>;

/** Returns what is wrong with an answer, whose form has not been checked. */
export function gradeAnswer(
  { kind, title = '', query, blocks, citations }: Partial<AskResponse>,
  { series, period, value, unit, source }: PublishedFigure,
): string | undefined {
  const said = `The answer is "${title}"`;
  const month = formatPeriod(period);
  if (kind !== 'answer') return `${said}, of the kind "${kind ?? 'none'}".`;
  if (String(query?.measures) !== series) return `${said}, about another series.`;
  if (String(query?.periods) !== period)
    return `${said}, about ${String(query?.periods ?? '') || 'no month'}.`;
  if (!isListOfObjects(blocks) || !isListOfObjects(citations))
    return `${said}, but it has an unexpected form.`;

  const stats: Stat[] = blocks.filter((block) => block.type === 'stat');
  // A single figure needs no month of its own, because the answer is about one month.
  const only = stats.length === 1 && stats[0]?.period === undefined ? stats[0] : undefined;
  const stat = stats.find((item) => item.period === period) ?? only;
  if (!stat) return `${said}, without a figure for ${month}.`;
  const headline = headlineQuantity({ value, unit }, period);
  const isRight =
    (stat.unit === unit && isClose(stat.value, value, 2)) ||
    (stat.unit === headline.unit && isClose(stat.value, headline.value, 3));
  if (!isRight) return `${said}, with ${String(stat.value)} ${String(stat.unit)} for ${month}.`;

  if (!citations.some(({ url }: Partial<Citation>) => url === source))
    return `${said}, without its source ${source}.`;
  return undefined;
}

const isListOfObjects = <Item>(value: Item[] | undefined): value is Item[] =>
  Array.isArray(value) && value.every((item) => item !== null && typeof item === 'object');

/** Equal when both are shown with this many decimals. The margin covers binary fractions. */
const isClose = (figure: number | undefined, value: number, digits: number): boolean =>
  typeof figure === 'number' && Math.abs(figure - value) <= 0.5 * 10 ** -digits + 1e-9;
