// One result for each quarter or year, or for each of several times: "gas by quarter in 2025",
// "average oil price in 2024 and 2025", "the best year for gas exports".
import { formatCount } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Block, Calculation, Cell, Context, SeriesView } from '../../contract.ts';
import {
  bySize,
  collect,
  groupOf,
  groupsBy,
  nth,
  overallFor,
  sumVolume,
  totalIn as totalInUnit,
  type Group,
} from '../../engine/index.ts';
import { calcOf, columnOf, prose } from '../../respond/blocks.ts';
import { extremeOf, orderOf } from '../../respond/questions.ts';
import { averageText, groupText, listOf, placeText, textOf, capital } from '../../respond/words.ts';
import { totalPart, type Part } from './parts.ts';
import type { Request } from './read.ts';

/** The quarters or years, or the times as they were asked for. */
export const groupsOf = ({
  by,
  times,
  months,
}: Pick<Request, 'by' | 'times' | 'months'>): Group[] =>
  by ? groupsBy(by, months) : times.map((time) => groupOf(time.value, time.months));

/** Undefined for a calculation that is not offered for quarters and years. */
export function groupedPart(request: Request, view: SeriesView, ctx: Context): Part | undefined {
  const { by, tasks, months, totalIn } = request;
  const how = tasks.find(({ name }) => /^(mean|sum)$/.test(name))?.name as
    'mean' | 'sum' | undefined;
  const pick = tasks.find(({ name }) => /^(max|min|rank)$/.test(name));
  if (tasks.length > Number(!!how) + Number(!!pick)) return undefined;
  const groups = groupsOf(request);
  const isKnown = (group: Group) => group.months.some((month) => view.points.has(month));
  const order = orderOf(pick);
  // "The highest month of each year."
  const isMonths = !!pick && !!by && request.isMonthOf;
  // "Is 2025 the best year?" is about the other years as well, and one with no figure may be better.
  if (isMonths ? how || pick.name === 'rank' : pick && groups.filter(isKnown).length < 2)
    return undefined;

  const figureOf = overallFor(view, months, ctx, how, totalIn);
  const isSum = how === 'sum' || (!how && view.measure.quantity === 'volume');
  const kind = isSum ? 'total' : 'average';
  const all = groups.filter(isKnown).map((group) => {
    const result = isMonths ? nth(view, group.months, 1, order) : figureOf(group.months);
    const amount =
      result.value === null ? '' : how === 'mean' ? averageText(result, view) : textOf(result);
    const name = groupText(group, view);
    const month = 'months' in result ? (result.months as string[])[0] : undefined;
    const text = `${amount} in ${month ? formatPeriod(month) : name}`;
    return { group, name, month, result, amount, value: result.value ?? 0, text };
  });
  if (all.some(({ result }) => result.value === null)) return totalPart(view, months);
  // The times without a figure are part of the question too.
  const asked = { ...collect(view, months), value: null };
  const isWhole = ({ group, result }: (typeof all)[number]) => result.used.length === group.size;

  // "Oil production by year" may mean the average day or the whole volume.
  const totals =
    by && !how && !isMonths && view.measure.quantity === 'rate'
      ? all.map(({ group }) => sumVolume(view, group.months))
      : [];
  const column = (label: string, result?: Calculation) =>
    columnOf({ shortName: label, unit: result?.unit ?? '', digits: result?.digits ?? 0 });
  const table: Block = {
    type: 'table',
    label: by ? `By ${by}` : 'Each of them',
    columns: [
      { label: by ? capital(by) : 'Months' },
      ...(isMonths ? [{ label: 'Month', kind: 'month' as const }] : []),
      column(capital(isMonths ? order : kind), all[0]?.result),
      ...(totals.length ? [column('Total', totals[0])] : []),
    ],
    rows: all.map(({ name, month, value }, index): Cell[] => [
      name,
      ...(month ? [month] : []),
      value,
      ...(totals[index] ? [totals[index].value] : []),
    ]),
  };
  const results = [...all.map(({ result }) => result), ...totals, asked];

  if (pick && !isMonths) {
    const whole = all.some(isWhole) ? all.filter(isWhole) : all;
    const { place = 1, count } = pick;
    const ordered = whole.toSorted(bySize(order));
    const best =
      pick.name === 'rank' && !pick.place
        ? ordered.slice(0, count)
        : ordered.filter(({ value }) => value === ordered[place - 1]?.value);
    const [first] = best;
    if (!first) return undefined;
    const noun = `${placeText(place, order)} ${by ?? kind}`;
    return {
      operation: pick.name as 'max' | 'min' | 'rank',
      head: by ? `${best.length > 1 ? formatCount(best.length, noun) : noun} for` : noun,
      text: listOf(best.map(({ text }) => text)),
      blocks: [
        calcOf(
          capital(noun),
          `Compared by the ${kind} of each ${by ?? 'time'}, ${whole.length} in all.`,
          first.result,
        ),
        ...all
          .filter((item) => !whole.includes(item))
          .map((item) =>
            prose(
              `Without ${item.group.label}`,
              `Only ${item.result.used.length} of its ${item.group.size} months are published. Its ${kind} so far is ${item.amount}${bySize(order)(item, first) < 0 ? `, which is ${order === 'highest' ? 'higher' : 'lower'}` : ''}.`,
            ),
          ),
        table,
      ],
      results,
    };
  }

  const ordered = (isMonths ? all : all.filter(isWhole)).toSorted(bySize(order));
  const [first] = ordered;
  const last = ordered.at(-1);
  const together = by || all.length < 2 ? [] : [figureOf(months)];
  return {
    operation: isMonths ? extremeOf(order) : (how ?? (isSum ? 'sum' : by ? 'mean' : 'range')),
    head: isMonths ? `${order} month of each ${by} for` : how ? kind : '',
    ...(by && !isMonths ? { tail: `by ${by}` } : {}),
    isDated: !by,
    text:
      all.length > 4 && first && last
        ? isMonths
          ? `the ${order} of all is ${first.text}`
          : `from ${last.text} to ${first.text}`
        : listOf([
            ...all.map(({ text }) => text),
            ...groups
              .filter((group) => !isKnown(group))
              .map((group) => `no figure for ${groupText(group, view)}`),
          ]),
    blocks: [
      table,
      ...together.map((result) =>
        calcOf('Together', `Over all of these months this is ${textOf(result)}.`, result),
      ),
    ],
    results: [...results, ...together],
  };
}

/** "What a quarter had on average": the total of all whole quarters, divided by their number. */
export function acrossPart(
  { across = 'year', months, totalIn }: Request,
  view: SeriesView,
  ctx: Context,
): Part | undefined {
  const isKnown = (month: string) => view.points.has(month);
  const whole =
    across === 'month'
      ? months.filter(isKnown).map((month) => ({ months: [month] }))
      : groupsBy(across, months).filter(
          ({ months: own, size }) => own.filter(isKnown).length === size,
        );
  const sum = overallFor(view, months, ctx, 'sum', totalIn)(whole.flatMap((it) => it.months));
  if (sum.value === null || !whole.length) return undefined;
  const shared = { ...sum, value: sum.value / whole.length };
  // A total in billions may leave less than one for each.
  const isSmall = shared.value < 1 && shared.unit.startsWith('billion');
  const result = isSmall ? totalInUnit(shared, shared.unit.replace('billion', 'million')) : shared;
  const text = `${textOf(result)} a ${across}`;
  return {
    operation: 'mean',
    head: 'average',
    text,
    blocks: [
      calcOf(
        'Average',
        `${textOf(sum)} over ${formatCount(whole.length, `whole ${across}`)} is ${text}.`,
        result,
      ),
      ...totalPart(view, months).blocks,
    ],
    // The times without a figure are part of the question too.
    results: [result, { ...collect(view, months), value: null }],
  };
}
