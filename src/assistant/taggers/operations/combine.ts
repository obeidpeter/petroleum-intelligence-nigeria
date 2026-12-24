// Puts the words of one calculation together. The order matters: "the biggest drop" has to become
// one thing before "biggest" is read as the highest month.
import type { OperationValue } from '../../contract.ts';
import type { Sentence } from '../sentence.ts';
import { range, tokensOf } from '../span.ts';
import { unique } from '../../../shared/unique.ts';
import type { Item } from './scan.ts';
import type { Kind } from './words.ts';

export interface Operation {
  tokens: number[];
  value: OperationValue;
}

/** The kinds that have another name in the contract. */
const kindNames = { comparative: 'compare', against: 'difference', limit: 'threshold' } as const;

export function combine(s: Sentence, found: readonly Item[]): Operation[] {
  let items = [...found];

  const of = (...kinds: Kind[]) => items.filter(({ kind }) => kinds.includes(kind));
  const extremes = () => of('max', 'min');
  const lists = (fits: (item: Item) => boolean) =>
    of('list').filter((item) => item.value.by === 'month' && fits(item));
  const isFree = (at: number) => !items.some(({ tokens }) => tokens.includes(at));
  /** The index, when one of these words stands there and belongs to nothing else yet. */
  const free = (at: number | undefined, words: string) =>
    at !== undefined && s.is(at, words) && isFree(at) ? at : undefined;

  /** Adds other items and words to an item. What is undefined is left out. */
  function join(
    item: Item,
    others: readonly (Item | undefined)[],
    words: readonly (number | undefined)[] = [],
    changes: Partial<Item> = {},
  ): void {
    const added = others.filter((other) => other !== undefined);
    const all = [...item.tokens, ...tokensOf(added), ...words];
    Object.assign(item, {
      ...changes,
      tokens: unique(all.filter((at) => at !== undefined)).sort((a, b) => a - b),
      start: Math.min(item.start, ...added.map(({ start }) => start)),
      end: Math.max(item.end, ...added.map(({ end }) => end)),
    });
    items = items.filter((other) => !added.includes(other));
  }

  /**
   * The words for the months that are looked for: "which month", "month with", "how many months".
   * With an item, the ones that are nearest to it: in "top 3 and bottom 3 months" they belong to
   * the second.
   */
  function months(near?: Item): number[] {
    const far = (at: number, { start, end }: Item) => (at < start ? start - at : at - end + 1);
    const all = s.indexes().filter((at) => s.isMonthSought(at) && isFree(at));
    const [at] = near ? all.sort((a, b) => far(a, near) - far(b, near)) : all;
    if (at === undefined || (near && extremes().some((item) => far(at, item) < far(at, near))))
      return [];
    const words = [at, free(at + 1, 'with|when|where|had|has|have|saw')];
    const before = at - 1 - Number(s.number(at - 1) !== undefined);
    if (free(before, 'which|what') !== undefined) words.push(before, at - 1);
    if (s.is(before, 'many') && s.is(before - 1, 'how')) words.push(before - 1, before);
    if (s.is(before, 'of') && s.is(before - 1, 'number')) words.push(before - 1);
    return words.filter((word) => word !== undefined).sort((a, b) => a - b);
  }

  /** The words "by how much", "how far" or "how many" that belong to a change. */
  function amountAsked({ start, end }: Item): number[] {
    const how = s.indexes().findLast(
      (at) =>
        free(at, 'how') !== undefined &&
        s.is(at + 1, 'much|far|many|big|large|wide') &&
        // "How many months did it fall" counts months.
        !s.is(at + 2, 'month|months|times') &&
        (at < start ? !s.isSplit(at, start) : s.is(at - 1, 'by') && at <= end + 1),
    );
    if (how === undefined) return [];
    return range(how - Number(s.is(how - 1, 'by')), how + 2);
  }

  /** "How did oil change" asks for the change. "How did oil fall" may ask why. */
  function question({ start }: Item): number | undefined {
    const how = free(s.find('how', undefined, start), 'how');
    return s.is((how ?? -2) + 1, 'did|do|does|has|have|is') ? how : undefined;
  }

  const than = ({ end }: Item) => free(s.find('than', end), 'than');

  /** "Above average": a comparison with the average, which is a calculation of its own. */
  function splitAverage(limit: Item, kind: Kind, words: readonly number[]): void {
    const at = limit.tokens.pop() as number;
    const direction = limit.value.side === 'above' ? 'up' : 'down';
    join(limit, [], words, { kind, value: { direction }, end: at });
    items.push({ kind: 'mean', value: {}, tokens: [at], start: at, end: at + 1 });
  }

  /** "Rising or falling", "e don go up or e don come down": no direction is assumed. */
  function joinOpposites(): void {
    for (const item of of('difference', 'trend')) {
      const own = free(item.start - 1, 'don|take');
      if (own) join(item, [], [own, free(own - 1, 'e')]);
    }
    for (const [index, second] of items.entries()) {
      const first = items[index - 1];
      if (first?.kind !== second.kind || first.value.direction === second.value.direction) continue;
      const [from, to] = [first.end, second.tokens[0] as number];
      if (s.find('or|abi', from, to) && s.hasOnly('or|abi|is|has|have|it|e|did', from, to))
        join(first, [second], range(from, to), { value: {} });
    }
  }

  /** "The gap between the highest and the lowest month". */
  function joinRange(): void {
    const gap = items.find(
      ({ kind, value }) => kind === 'range' || (kind === 'difference' && !value.direction),
    );
    const [[high], [low]] = [of('max'), of('min')];
    if (gap && high && low) join(gap, [high, low], months(), { kind: 'range', value: {} });
  }

  /** "The biggest drop", "grew the most". The second biggest is not offered. */
  function joinLargestChange(): void {
    for (const change of of('difference')) {
      if (s.is(change.start, 'gap|difference|differences|differ')) continue;
      const against = of('against').find(({ end }) => end === change.start);
      const from = against?.start ?? change.start;
      const extreme = extremes().find(({ start, end }) =>
        end <= from
          ? s.hasOnly('single|monthly|percentage|percent|one', end, from)
          : s.is(start, 'most') && s.isClosed(end) && !s.isSplit(change.end, start),
      );
      if (!extreme) continue;
      const isPlaced = s.place(extreme.start - 1) !== undefined;
      const isPercent = s.find('percentage|percent', extreme.end, from) !== undefined;
      const within = items.filter(({ start, end }) => start >= extreme.end && end <= from);
      // "The largest annual rise" could be that of a year or of a month against the year before.
      const isOffered =
        extreme.kind === 'max' &&
        !isPlaced &&
        within.every(({ value }) => (value.by ?? 'month') === 'month');
      join(
        change,
        [extreme, against, ...within],
        isPlaced ? [extreme.start - 1] : isOffered ? months() : [],
        {
          kind: isOffered ? 'largest-change' : 'unsupported',
          value: { ...change.value, ...against?.value, ...(isPercent && { percent: true }) },
        },
      );
    }
  }

  /** "Rank the months by production", "monthly production from highest to lowest". */
  function joinRanking(): void {
    const [first, ...others] = of('rank');
    if (!first) return;
    const order = [first, ...others].find(({ value }) => value.order)?.value.order;
    const [top] = extremes();
    if (top && !order) return join(top, [first]);
    // "Rank the quarters of 2025" says the same as "rank production by quarter".
    const group = first.end + Number(s.is(first.end, 'the|all'));
    const by = s.is(group, 'quarters') ? 'quarter' : s.is(group, 'years') ? 'year' : undefined;
    const words = by ? [] : months();
    join(
      first,
      [...others, ...lists(() => true)],
      [...words, free((words.at(-1) ?? 0) + 1, 'by')],
      {
        value: { order: order ?? 'highest' },
      },
    );
    if (by) addGroup(group, by);
  }

  /** "Quarters" in "rank the quarters" and "the top 2 quarters". */
  function addGroup(at: number, by: 'quarter' | 'year'): void {
    const tokens = [at, free(at + 1, 'by')].filter((own) => own !== undefined);
    items.push({ kind: 'list', value: { by }, tokens, start: at, end: at + tokens.length });
  }

  /** "Two" in "the two highest months", and not "3" in "the highest 3-month average". */
  function isCount(at: number, { start, end }: Item): boolean {
    const count = s.number(at) ?? 0;
    if (count < 2 || count > 60 || !Number.isInteger(count) || !isFree(at)) return false;
    if (s.is(at - 1, 'last|past|next|first|previous')) return false;
    if (s.is(at + 1, 'month|months')) return s.gap(at + 1) !== '-';
    return at + 1 === start || (at === end && (s.isClosed(at + 1) || s.startsFigure(at + 1)));
  }

  /** The highest month, the second highest, the top three. */
  function joinExtremes(): void {
    for (const extreme of extremes()) {
      const { kind, start, end } = extreme;
      const words = months(extreme);
      const month = words.find((at) => s.is(at, 'month|months')) ?? -1;
      const place = isFree(start - 1) ? s.place(start - 1) : undefined;
      const countAt = [start - 1, end, month - 1].find((at) => isCount(at, extreme)) ?? -1;
      const count = s.number(countAt);
      // "The top 3 highest months" says the same thing twice.
      const twin = kind === 'max' ? 'top|best' : 'bottom|worst';
      const isTwice = countAt < start && s.is(countAt - 1, twin);
      join(
        extreme,
        lists((list) => list.start === end || list.end === start),
        [...words, place ? start - 1 : count && countAt, isTwice ? countAt - 1 : undefined],
        place || count || s.is(month, 'months')
          ? {
              kind: 'rank',
              value: {
                ...(place ? { place } : count ? { count } : {}),
                order: kind === 'max' ? 'highest' : 'lowest',
              },
            }
          : {},
      );
      // "The average of the top three months" needs two steps, which no answer makes.
      const from = extreme.tokens[0] as number;
      const over = from - (s.is(from - 1, 'the|our') ? 2 : 1);
      const whole = of('mean', 'sum').find(
        ({ end }) => end <= over && s.find('and|or', end, over) === undefined,
      );
      if (count && whole && s.is(over, 'of|for|in|over'))
        join(whole, [extreme], [free(over, 'of|for|in|over')], { kind: 'unsupported' });
    }
  }

  /** "By how much", "in percent", "monthly change", "total change". */
  function joinChanges(): void {
    for (const own of of('comparative', 'limit')) {
      const how = amountAsked(own);
      if (!how.includes(own.start - 1)) continue;
      if (own.kind === 'comparative') join(own, [], [...how, than(own)], { kind: 'difference' });
      else if (own.value.limit === 'average') splitAverage(own, 'difference', how);
    }
    // "In percent" and "as a percentage", but not "as a percentage of".
    const percents = () =>
      of('share').filter(({ end }) => s.is(end - 1, 'percent|percentage') && !s.is(end, 'of'));
    const wordsBefore = (all: readonly Item[]) => all.map(({ start }) => free(start - 1, 'by|in'));
    const [compared] = of('compare', 'comparative');
    if (compared && percents()[0] && !of('difference')[0])
      join(compared, percents(), wordsBefore(percents()), {
        value: { ...compared.value, percent: true },
      });
    for (const change of of('difference')) {
      const before = of('sum', 'list').find(
        ({ value, end }) =>
          value.by !== 'quarter' &&
          end <= change.start &&
          s.hasOnly('percentage|percent', end, change.start),
      );
      const percent = percents();
      const [against] = of('against');
      const by = before?.value.by;
      const previous =
        against?.value.against ?? (by && (by === 'month' ? 'month-before' : 'year-before'));
      const own = [
        change.value.direction ? undefined : question(change),
        ...amountAsked(change),
        ...wordsBefore(percent),
      ];
      join(change, [against, before, ...percent], own, {
        value: {
          ...change.value,
          ...(previous ? { against: previous } : {}),
          ...(percent.length ? { percent: true } : {}),
        },
      });
    }
  }

  /** "How many months were above 1.7 million barrels a day". */
  function joinLimits(): void {
    for (const limit of of('limit')) {
      const often = s.find('often') ?? 0;
      const words = s.is(often - 1, 'how') ? [often - 1, often] : months();
      if (limit.value.limit === 'average' && !words.length) splitAverage(limit, 'comparative', []);
      else
        join(
          limit,
          [
            ...lists(({ start }) => s.is(start, 'each|every')),
            of('ratio').find(({ start }) => s.is(start, 'how')),
          ],
          words,
        );
    }
  }

  /** "June or July, which is higher", "how many times higher". */
  function joinComparisons(): void {
    for (const own of of('comparative')) {
      const ratio = of('ratio').find(({ end }) => end === own.start);
      const which = free(s.find('which', undefined, own.start), 'which');
      if (ratio) join(ratio, [own], [than(own)], { value: own.value });
      else join(own, of('compare'), [than(own), which, which && free(which + 1, 'one|month')]);
    }
  }

  // "How does that compare" comes first, because a change takes a "how" as well.
  for (const compare of of('compare'))
    if (s.is(compare.start, 'compare|compares|comparing')) {
      // "Compare June with May". In "compare oil from June to May", the "to" belongs to a time.
      const other =
        s.find('with|against|versus', compare.end) ??
        (s.has('from|between')
          ? undefined
          : s.indexes(compare.end).find((at) => s.is(at, 'to') && !s.isInName(at)));
      const against = of('compare').filter(({ start }) => start === other);
      join(compare, against, [
        question(compare),
        against.length ? undefined : free(other, 'with|to'),
      ]);
    }
  joinOpposites();
  joinRange();
  joinLargestChange();
  joinRanking();
  joinExtremes();
  // "The monthly average", "on average every month"
  for (const mean of of('mean'))
    join(
      mean,
      lists(
        ({ start, end }) =>
          start === mean.end || end === mean.start || s.is(start, 'per|a|each|every'),
      ),
    );
  joinChanges();
  joinLimits();
  joinComparisons();
  // "A table by month", "a breakdown by month" and "a chart by month" are one thing each.
  const by = of('list').find(({ value }) => value.by);
  if (by) join(by, [...of('parts'), ...of('list').filter(({ value }) => !value.by)]);
  const [chart] = of('trend');
  if (chart)
    join(
      chart,
      lists(() => true),
    );

  return items
    .map(({ kind, value, tokens }): Operation => {
      const name =
        kind in kindNames
          ? kindNames[kind as keyof typeof kindNames]
          : (kind as OperationValue['name']);
      return { tokens, value: name === 'unsupported' ? { name } : { name, ...value } };
    })
    .sort((a, b) => (a.tokens[0] as number) - (b.tokens[0] as number));
}
