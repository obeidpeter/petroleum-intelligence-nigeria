// Replies that set months, years or quarters against each other.
import type { Block, Calculation, Context, Draft, SeriesView } from '../../contract.ts';
import { collect, compare, overall, point, trend } from '../../engine/index.ts';
import { calcOf, statOf, textBlock, workingsOf } from '../../respond/blocks.ts';
import {
  changeBlock,
  changeCalc,
  dailyChange,
  differenceText,
  extremes,
  judged,
  lengthNote,
  overTime,
  percentBlock,
  timesTable,
  totalBlock,
} from '../../respond/changes.ts';
import {
  changeText,
  fromTo,
  listOf,
  monthBeside,
  resultText,
  upperFirst,
} from '../../respond/words.ts';
import { formatPeriods } from '../../../shared/periods.ts';
import type { Group, PlanOf, Request } from './plan.ts';
import { missingText, replyFor } from './say.ts';

/** A group with its figure. */
interface Side extends Group {
  /** The published months that the figure is made of. */
  used: readonly string[];
  result: Calculation;
}

const nameOf = ({ name }: Group) => name;
const isPart = ({ used, months }: Side) => used.length < months.length;
/** "2026 (January to August)" when that is all there is. */
const shownAs = (side: Side) =>
  isPart(side)
    ? `${side.name} (${formatPeriods(side.used).replace(/^(\D+) \d+$/, '$1')})`
    : side.name;
const calendar = (months: readonly string[]) => months.map((month) => month.slice(5));

/**
 * The figure of each group. A year that is not over is set against the same months of the other
 * year. A volume of equally many months is added up, and everything else is averaged.
 */
function sidesOf(view: SeriesView, groups: readonly Group[], request: Request, context: Context) {
  const { total, average, isCompared } = request;
  const all = groups.map(({ months }) => collect(view, months).used);
  const isPair = groups.length === 2;
  const [a, b] = groups.map(({ months }) => calendar(months).join());
  const isAlike = isPair && a === b;
  const inBoth = (month: string) => all.every((own) => calendar(own).includes(month.slice(5)));
  const used = isAlike ? all.map((own) => own.filter(inBoth)) : all;
  const { quantity } = view.measure;
  const isTotal =
    (total ? /^(rate|volume)$/.test(quantity) : quantity === 'volume' && !average) &&
    (isPair
      ? used[0]?.length === used[1]?.length
      : groups.some(({ months }, index) => months.length === used[index]?.length));
  const how = isTotal ? 'sum' : average || quantity === 'volume' ? 'mean' : undefined;
  const figureFor = (months: readonly string[]) =>
    months.length === 1 ? point(view, months[0] as string) : overall(view, months, context, how);
  const sides = groups.map((group, index): Side => {
    const own = used[index] ?? [];
    // Without any figure, the result says so for the months asked for.
    return { ...group, used: own, result: figureFor(own.length ? own : group.months) };
  });
  // With the months that were left out, so that the reply can say what is missing.
  const whole = groups.map(({ months }) => figureFor(months));
  const areMonths = groups.every(({ months }) => months.length === 1);
  const periods = groups.flatMap(({ months }) => months);
  const operation: 'compare' | 'difference' = isCompared ? 'compare' : 'difference';
  const known = sides.filter(({ result }) => result.value !== null);
  const kind = isTotal ? 'total' : 'average';
  return {
    kind,
    sides,
    areMonths,
    when: areMonths ? formatPeriods(periods) : `${kind} for ${listOf(sides.map(shownAs))}`,
    reply: { operation, periods, results: whole },
    refused:
      known.length < sides.length
        ? missingText(
            view,
            request,
            { operation, periods, results: whole },
            known.map(({ name, result }) =>
              textBlock(areMonths ? name : `${name}, ${kind}`, `${resultText(result)}.`),
            ),
          )
        : undefined,
  };
}

/** A month as a published figure, and several with what was worked out from them. */
function figureOf({ measure }: SeriesView, { name, months, result }: Side, kind: string): Block {
  const [first] = result.points;
  if (months.length === 1 && first) return statOf(measure, first);
  const label = name.includes(kind) ? upperFirst(name) : `${name}, ${kind}`;
  return calcOf(label, `${formatPeriods(result.used)}: ${resultText(result)}.`, result);
}

export function twoTimes(
  view: SeriesView,
  { groups, subject, isAverage }: PlanOf<'two'>,
  request: Request,
  context: Context,
): Draft {
  const { sides, areMonths, kind, when, reply, refused } = sidesOf(view, groups, request, context);
  if (refused) return refused;
  const { which, isCompared, total } = request;
  const percent = request.percent || request.isRate;
  const [from, to] = sides as [Side, Side];
  const { periods } = reply;

  // The one that "higher" is said of, the answer to "which was higher", or else the later one.
  const rise = compare(from.result, to.result);
  const isFirst = which ? rise.value && rise.direction !== which : subject?.name === from.name;
  const [other, own] = isFirst ? [to, from] : [from, to];
  const change = isFirst ? compare(to.result, from.result) : rise;
  const isBeside = isCompared || subject !== undefined;
  const name = areMonths ? monthBeside(own.used[0] as string, other.used[0] as string) : own.name;
  const isCut = !isAverage && sides.some(isPart);
  const within = trend(view, isCompared || areMonths ? [] : to.months);
  return replyFor(view, request, {
    ...reply,
    when: isAverage
      ? listOf([to, from].map(nameOf))
      : isBeside || !areMonths
        ? when
        : fromTo(from.used[0] as string, to.used[0] as string),
    said: judged(
      isBeside
        ? `${name} was ${differenceText(change, percent)}`
        : changeText(change, { percentFirst: percent }),
      change,
      request,
      isBeside ? ['higher', 'lower'] : undefined,
    ),
    remarks: isCut
      ? ['The other months are left out, because one of the two has no figure for them.']
      : [],
    blocks: [
      ...(percent ? percentBlock(change, other.name, own.name) : []),
      changeCalc(
        'Change',
        isBeside
          ? `${upperFirst(own.name)} was ${differenceText(change)} ${rise.value ? 'than' : 'as'} ${other.name}.`
          : `${from.name} to ${to.name}: ${changeText(change)}.`,
        change,
      ),
      ...sides.map((side) => figureOf(view, side, kind)),
      ...(areMonths || kind === 'total' ? dailyChange(view, from.used, to.used) : []),
      ...(within.from && within.to
        ? [changeBlock(`Within ${to.name}`, within.from.month, within.to.month, within)]
        : []),
      ...(areMonths
        ? sides.flatMap(({ used }) => (total ? totalBlock(view, used) : []))
        : [overTime(view, periods)]),
      ...workingsOf(view, areMonths ? periods : [], context),
    ],
    results: [change, ...reply.results],
  });
}

/** Three or more months, years or quarters side by side. */
export function many(
  view: SeriesView,
  { groups }: PlanOf<'many'>,
  request: Request,
  context: Context,
): Draft {
  const { sides, areMonths, kind, when, reply, refused } = sidesOf(view, groups, request, context);
  if (refused) return refused;
  // The total of a year that is not over is smaller for that reason alone.
  const isFull = (side: Side) => kind !== 'total' || !isPart(side);
  const valueOf = ({ result }: Side) => result.value as number;
  const full = sides.filter(isFull).sort((a, b) => valueOf(b) - valueOf(a));
  const [high, low] = [full[0], full.at(-1)] as [Side, Side];
  const rows = sides.map((side, index) => {
    const before = sides[index - 1];
    const { name, months, used, result } = side;
    return {
      name: areMonths ? (months[0] as string) : name,
      value: result.value,
      change: before && isFull(before) && isFull(side) ? compare(before.result, result) : undefined,
      part: isPart(side) ? formatPeriods(used) : undefined,
    };
  });
  return replyFor(view, request, {
    ...reply,
    when,
    said:
      valueOf(high) === valueOf(low)
        ? 'the same in all'
        : `highest in ${high.name}, lowest in ${low.name}`,
    remarks:
      full.length < sides.length ? ['A total without every month is shown but not compared.'] : [],
    blocks: [
      timesTable(areMonths ? 'By month' : `The ${kind} of each`, view, rows, high.result),
      ...(areMonths
        ? [
            ...extremes(view, reply.periods),
            ...lengthNote(view, reply.periods),
            ...(request.total ? [totalBlock(view, reply.periods)] : []),
          ]
        : [high, low].map((side) => figureOf(view, side, kind))),
    ],
  });
}
