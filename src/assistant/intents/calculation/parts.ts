// One calculation over several months, as words and as blocks.
import { formatCount } from '../../../shared/format.ts';
import { formatPeriods } from '../../../shared/periods.ts';
import type {
  Block,
  Calculation,
  Context,
  Operation,
  OperationValue,
  SeriesView,
} from '../../contract.ts';
import { compare, mean, nth, range, rank, sumVolume, totalIn } from '../../engine/index.ts';
import {
  calcOf,
  dailyLine,
  placesTable,
  statsNamed,
  textBlock,
  workingOf,
} from '../../respond/blocks.ts';
import { changeCalc, differenceText } from '../../respond/changes.ts';
import { limitFor } from '../../respond/limits.ts';
import { extremeOf, orderOf } from '../../respond/questions.ts';
import {
  averageText,
  listOf,
  monthText,
  placedText,
  placeText,
  resultText,
  sayResult,
} from '../../respond/words.ts';
import { thresholdPart } from './threshold.ts';

export interface Part {
  operation: Operation;
  /** What stands before and after the name of the measure: "average", "by quarter". */
  head?: string;
  tail?: string;
  /** What stands before the text in a reply with several parts. */
  name?: string;
  text: string;
  /** The text names the months, so that the title need not. */
  isDated?: boolean;
  blocks: Block[];
  results: Calculation[];
}

/** A longer table is not read on a phone. */
export const longestTable = 36;

export function partFor(
  task: OperationValue,
  view: SeriesView,
  months: readonly string[],
  context: Context,
  unit?: string,
): Part | undefined {
  if (task.name === 'threshold') {
    const limit = limitFor(view, task.limit, months);
    return limit && thresholdPart(task, limit, months);
  }
  if (task.name === 'mean') return average(view, months);
  if (task.name === 'sum') return totalPart(view, months, unit);
  if (task.name === 'range') return gapPart(view, months);
  if (task.name === 'difference') return fromAverage(view, months, task);
  return task.name === 'rank' && !task.place
    ? ranking(view, months, task)
    : extremePart(view, months, task, context);
}

/** `pooled` is for a share, which is worked out from the totals. */
export function average(view: SeriesView, months: readonly string[], pooled?: Calculation): Part {
  const result = pooled ?? mean(view, months);
  const text = averageText(result, view);
  const say = `Over ${formatCount(result.used.length, 'month')} this is ${text}.`;
  return {
    operation: 'mean',
    head: 'average',
    name: 'average',
    text,
    blocks: [
      calcOf(pooled ? 'All of them together' : 'Average', say, result),
      ...dailyLine(view, months),
    ],
    results: [result],
  };
}

export function totalPart(view: SeriesView, months: readonly string[], unit?: string): Part {
  const { quantity, display } = view.measure;
  const sum = sumVolume(view, months);
  const result = totalIn(sum, unit ?? sum.unit);
  const larger = display?.unit.endsWith('/d') ? totalIn(sum, display.unit.slice(0, -2)) : result;
  const rate = quantity === 'rate' ? [mean(view, months)] : [];
  const daily = dailyLine(view, months);
  const text = sayResult(result);
  const { length } = result.used;
  return {
    operation: 'sum',
    head: 'total',
    name: 'total',
    text,
    blocks: [
      calcOf(
        'Total',
        `${length > 1 ? `The ${quantity === 'rate' ? 'days' : 'figures'} of ${formatCount(length, 'month')} add up to` : 'In the whole month this is'} ${text}${larger.unit === result.unit ? '' : `, or ${sayResult(larger)}`}.`,
        result,
      ),
      ...(daily.length
        ? daily
        : rate.map((own) => calcOf('A day', `On average this is ${sayResult(own)}.`, own))),
    ],
    results: [result, ...rate],
  };
}

function extremePart(
  view: SeriesView,
  months: readonly string[],
  task: OperationValue,
  context: Context,
): Part {
  const { place = 1 } = task;
  const order = orderOf(task);
  const result = nth(view, months, place, order);
  const [month] = result.months;
  const name = placeText(place, order);
  return {
    operation: place > 1 ? 'rank' : extremeOf(order),
    head: `${name} month for`,
    name,
    text: month ? `${resultText(result)} in ${formatPeriods(result.months)}` : '',
    blocks: month
      ? [
          ...statsNamed(view, { [name]: month }),
          ...dailyLine(view, [month]),
          ...(place > 1
            ? [placesTable('In order', view.measure, rank(view, months, place, order).ranked)]
            : []),
          ...workingOf(view.measure, month, context),
        ]
      : [],
    results: [result],
  };
}

/** How far the highest or the lowest month is from the average. */
function fromAverage(view: SeriesView, months: readonly string[], task: OperationValue): Part {
  const base = average(view, months);
  const [usual] = base.results as [Calculation];
  const change = compare(usual, nth(view, months, 1, orderOf(task)));
  const text = `${differenceText(change)} than the average of ${base.text}`;
  return {
    ...base,
    operation: 'difference',
    head: '',
    name: '',
    text,
    blocks: [changeCalc('Against the average', `This is ${text}.`, change), ...base.blocks],
    results: [usual, change],
  };
}

/** Without a count, every month in order. */
function ranking(view: SeriesView, months: readonly string[], task: OperationValue): Part {
  const { count = Infinity } = task;
  const order = orderOf(task);
  const { ranked, ...result } = rank(view, months, count, order);
  const last = ranked.at(-1);
  const equal = result.points.filter(
    (item) => item.value === last?.value && !ranked.includes(item),
  );
  const texts = ranked.map((item) => monthText(view.measure, item));
  const isAll = count === Infinity;
  const name = isAll
    ? `months from the ${order === 'highest' ? 'highest to the lowest' : 'lowest to the highest'}`
    : formatCount(ranked.length, `${order} month`);
  const note =
    ranked.length > longestTable
      ? `The table has the first ${longestTable} of ${ranked.length} months.`
      : equal.length
        ? `The last figure is also that of ${formatPeriods(equal.map(({ month }) => month))}.`
        : '';
  return {
    operation: 'rank',
    head: `${name} for`,
    name,
    text: texts.length > 3 ? `from ${texts[0]} to ${texts.at(-1)}` : listOf(texts),
    blocks: [
      placesTable('In order', view.measure, ranked.slice(0, longestTable)),
      ...(note ? [textBlock('Not in the table', note)] : []),
    ],
    results: [{ ...result, months: isAll ? result.months : ranked.map(({ month }) => month) }],
  };
}

function gapPart(view: SeriesView, months: readonly string[]): Part {
  const { lowest, highest, ...found } = range(view, months);
  const result = { ...found, unit: found.unit === '%' ? 'percentage points' : found.unit };
  const [low, high] = [placedText(view, lowest), placedText(view, highest)];
  return {
    operation: 'difference',
    head: 'gap between the highest and the lowest month for',
    name: 'range',
    text: resultText(result),
    blocks: [
      calcOf('Highest less lowest', `${high} less ${low}.`, result),
      ...statsNamed(view, { highest: highest[0], lowest: lowest[0] }),
    ],
    results: [{ ...result, months: [...lowest, ...highest] }],
  };
}
