import type { Context, OperationValue, SeriesView, TaggedQuestion } from '../../contract.ts';
import { monthsAskedFor } from '../../engine/index.ts';
import { spansOf } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';
import { addMonths, formatPeriod, monthsBetween, wholeSpans } from '../../../shared/periods.ts';
import { asksYesNo, openingVerb, unitAskedFor, unitWords, wordBefore } from '../claims.ts';
import type { Group, Plan, Request } from './plan.ts';
import { inOrder, shifted, sideWords, timeOf, type Time } from './words.ts';

const handled = /^(compare|difference|trend|largest-change|mean|sum|list)$/;
/** The words before the time that something is compared with. */
const reference = /^(than|with|to|against|versus|from|above|below|over|under)$/;
/** "Higher" is said of one of two times. "Rose" and "got higher" are said of the time between them. */
const comparative =
  /(?<!\bg[eo]ts? )\b(than|above|below|higher|lower|more|less|fewer|better|worse|bigger|smaller|greater)\b/i;

/** Undefined when the question is for another intent. */
export function read(q: TaggedQuestion, ctx: Context): Request | undefined {
  const operations = spansOf(q, 'operation');
  const find = (name: OperationValue['name']) =>
    operations.find(({ value }) => value.name === name);
  const list = find('list');
  const by = list?.value.by;
  const isEvery = /^(every|each)\b/i.test(list?.surface ?? '');
  const largest = find('largest-change')?.value;
  const asking = spansOf(q, 'question');
  const measures = spansOf(q, 'measure');
  const periods = spansOf(q, 'period');
  const ids = unique(measures.flatMap(({ value }) => value.ids));
  // Two figures that are both clear are for the intent about several measures.
  const isClear = ids.length === 1 && !measures.some(({ value }) => value.partial);
  if (
    operations.some(({ value }) => !handled.test(value.name) || (value.name === 'list' && !by)) ||
    asking.some(
      ({ value: { word } }) =>
        /^(why|who|where|meaning|how-much-is)$/.test(word) || (word === 'when' && !largest),
    ) ||
    spansOf(q, 'polarity').some(({ optional }) => !optional) ||
    periods.some(({ value }) => value.form === 'unread') ||
    (!isClear && measures.length > 1)
  )
    return undefined;

  const view = isClear ? ctx.measures.get(ids[0] as string) : undefined;
  const units = spansOf(q, 'unit');
  const unit = view && unitAskedFor(view, units, Boolean(find('sum')));
  // Without a clear figure, "latest" is that of the first one. The question back has its own months.
  const base = view ?? [...ctx.measures.values()][0];
  if (unit === null || !base?.latest) return undefined;
  const { latest } = base;
  const all = monthsAskedFor(undefined, base);
  const isPublished = (month: string) => base.points.has(month);
  const present: Group = { months: [latest], name: formatPeriod(latest) };
  const about = `${present.name} is the latest published month.`;
  // The same months count once: "June 2026, yes, June".
  const read = periods.map((span) => timeOf(q, span, base));
  const times = [...new Map(read.map((time) => [time.months.join(), time])).values()];
  const [first, second, third] = times;
  // "Down since 2021, and in 2025": all the months since then are no side to set 2025 against.
  const isInside = times.some(
    ({ opening, months, isMonth }) =>
      opening === 'since' &&
      !isMonth &&
      times.some(
        (time) => time.months !== months && time.months.every((it) => months.includes(it)),
      ),
  );
  if (isInside) return undefined;

  const difference = find('difference')?.value;
  const mean = find('mean');
  const isTrend = Boolean(find('trend'));
  const directed = operations.find(({ value }) => value.direction);
  const said = directed?.surface ?? '';
  const direction = directed?.value.direction;
  const isWhich = /\bwhich\b/i.test(said);
  const which = isWhich ? direction : undefined;
  const claim = isWhich ? undefined : direction;
  const chart = operations.some(({ value }) => value.chart);
  const isCompared = Boolean(find('compare')) && !difference && !isTrend;
  const uses = [measures, periods, operations, units, asking].flat();
  const chosen = choose();
  return (
    chosen && {
      view,
      unit,
      isCompared,
      claim,
      which,
      isYesNo: asksYesNo(q),
      percent: operations.some(({ value }) => value.percent),
      isRate: Boolean(difference?.against),
      isEvery,
      chart,
      total: Boolean(find('sum')),
      average: Boolean(mean),
      uses,
      words: [
        ...sideWords(q, { chart, which, times }),
        ...(view && measures[0] ? unitWords(q, measures[0], view) : []),
        ...(view ? [] : openingVerb(q)),
      ],
      ...chosen,
    }
  );

  function choose(): { plan: Plan; remark?: string } | undefined {
    if (!operations.length) {
      // "Gas production since 2021" has no word for a calculation.
      const isOpen = first && !second && /^(since|over)$/.test(first.opening);
      return view && isOpen && !first.isMonth ? ofSpan(first) : undefined;
    }
    if (!isCompared && !difference && !isTrend && !largest) return undefined;
    const isOneMonth = first?.isMonth && !second;
    const isMixed = times.some(({ isMonth }) => isMonth !== first?.isMonth);
    if (!view) {
      // In "compare June and July 2025 to 2024", single months are the ones that were named.
      return largest ? undefined : ask(isMixed ? times.filter(({ isMonth }) => isMonth) : times);
    }
    if (largest)
      return second || isOneMonth ? undefined : ofSteps(first, largest.direction ?? 'any');
    if (isMixed || (mean && !second && reference.test(wordBefore(q, mean.start, periods))))
      return third ? undefined : ofAverage();
    if (by && by !== 'month') return second || isOneMonth ? undefined : split(by, first?.months);
    if (!first) return withoutTime();
    if (third) return { plan: { shape: 'many', groups: inOrder(times) } };
    if (second) {
      const pair = two(first, second);
      const { subject, groups } = pair.plan;
      if (!isEvery || !subject) return pair;
      return first.months.length === second.months.length
        ? { plan: { shape: 'each', groups, subject } }
        : undefined;
    }
    return first.isMonth ? ofMonth(first) : ofSpan(first);
  }

  function ask(named: readonly Time[]) {
    const months = named.flatMap((time) => time.months);
    return { plan: { shape: 'ask' as const, months, names: named.map(({ name }) => name) } };
  }

  function two(a: Group & { opening?: string }, b: Group & { opening?: string }, remark = '') {
    const groups = inOrder([a, b]) as [Group, Group];
    // In "was May higher than June" it is May, unless "than" stands before it.
    const isAfter = reference.test(a.opening ?? '') && !reference.test(b.opening ?? '');
    const subject = claim && comparative.test(said) ? (isAfter ? b : a) : undefined;
    return { plan: { shape: 'two' as const, groups, ...(subject && { subject }) }, remark };
  }

  function againstLatest(time: Group, own: Group = present) {
    return two(time, own, own === present ? about : `It is set against ${own.name}.`);
  }

  /** Against the time before it, or against the same one a year before. */
  function againstBefore({ months, name }: Group, remark = '') {
    const isYear = difference?.against === 'year-before';
    const other = shifted(months, isYear ? -12 : -months.length);
    return two(other, { months, name }, remark || `${name} is set against ${other.name}.`);
  }

  /** "Above the average of 2025": one month, or else the latest one, against several. */
  function ofAverage() {
    const single = times.find(({ isMonth }) => isMonth);
    const over = times.find(({ isMonth }) => !isMonth) ?? { name: 'all months', months: all };
    const average: Group = { name: `the average of ${over.name}`, months: over.months };
    const own = single ?? present;
    return {
      plan: {
        shape: 'two' as const,
        groups: [average, own] as const,
        subject: own,
        isAverage: true as const,
      },
      remark: single ? '' : about,
    };
  }

  /** "By year", "the annual change": every year or quarter in the months asked for. */
  function split(size: string, months: readonly string[] = all) {
    const groups = wholeSpans(months.filter(isPublished), size === 'year' ? 12 : 3).map((own) =>
      shifted(own, 0),
    );
    const [a, b] = groups;
    if (groups.length > 2) return { plan: { shape: 'many' as const, groups } };
    return a && b && two(a, b);
  }

  function ofSteps(time?: Time, size?: 'up' | 'down' | 'any') {
    const value = time?.span.value;
    return {
      plan: {
        shape: 'steps' as const,
        months: time?.months ?? all,
        isWithin: value?.form === 'span' && Boolean(value.ends),
        largest: size,
        isYearly: (largest?.against ?? difference?.against) === 'year-before',
      },
    };
  }

  function withoutTime(): { plan: Plan; remark?: string } {
    if (chart) return { plan: { shape: 'span', months: all } };
    if (difference?.against) return againstBefore(present, about);
    if (isCompared && !claim) return ask([]);
    return { plan: { shape: 'now' }, remark: about };
  }

  function ofMonth(time: Time): { plan: Plan; remark?: string } | undefined {
    const [month = ''] = time.months;
    // There are no names for months before 2000.
    if (month < '2001-01') return undefined;
    // "Higher than in January" and "compared with a year ago" speak of the present.
    const isReference = !isTrend && reference.test(time.opening);
    if ((isReference || time.span.value.form === 'before-latest') && month < latest)
      return againstLatest(time);
    return isCompared ? ask([time]) : againstBefore(time);
  }

  function ofSpan(time: Time): { plan: Plan; remark?: string } | undefined {
    const { months, opening, span } = time;
    const { value } = span;
    const [label, ends] = value.form === 'span' ? [value.label, value.ends] : [];
    const start = months[0] as string;
    if (difference && (by || difference.against === 'month-before')) return ofSteps(time);
    if (ends && difference) {
      const [from, to] = ends.map((end) => shifted(monthsAskedFor(end, base as SeriesView), 0));
      return from && to && two(from, to);
    }
    const isYearly = difference?.against === 'year-before';
    if (months.length > 12 && (isYearly || mean)) return split('year', months);
    if (difference && (isYearly || label)) return againstBefore(time);
    if (isCompared && label && reference.test(opening)) {
      // The same part of the present year, or the next one when that is the same.
      const { length } = months;
      const count = Math.max(1, Math.floor(monthsBetween(start, latest) / length));
      return againstLatest(time, shifted(months, count * length));
    }
    if (mean && !isTrend) return undefined;
    // "After February" begins with March, and the question is what became of the February figure.
    const isAfter = opening === 'after' && value.form === 'span' && value.from === start;
    return {
      plan: { shape: 'span', months: isAfter ? [addMonths(start, -1), ...months] : months },
      remark:
        value.form === 'last'
          ? `These are the last ${months.filter(isPublished).length} months with a figure.`
          : '',
    };
  }
}
