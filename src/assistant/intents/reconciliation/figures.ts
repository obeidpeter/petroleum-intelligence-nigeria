// What the records say about single figures: whether an amount is right, whether a figure was
// revised, and whether the parts of a total add up to it.
import { convert } from '../../../shared/conversion.ts';
import type { Measure } from '../../../shared/measures.ts';
import { formatPeriod, formatPeriods } from '../../../shared/periods.ts';
import { isWithin } from '../../../shared/tolerance.ts';
import type { Entity } from '../../../shared/types.ts';
import type { Context, Draft, SeriesView } from '../../contract.ts';
import { add, point, viewIn } from '../../engine/index.ts';
import { monthsTable, statOf, textOf } from '../../respond/blocks.ts';
import { figure, listOf, resultText, upperFirst } from '../../respond/words.ts';
import type { WrittenAmount } from '../../taggers/units/read.ts';
import { also, passagesOn } from './passages.ts';
import { monthsOf, reply, subjectOf } from './reply.ts';
import { withoutFigure } from '../uncovered/missing.ts';

const isDaily = (unit: string): boolean => /( a day|\/d)$/.test(unit);

/** The unit that an amount is meant in. People leave out "a day", and "barrels" after "million". */
function unitMeant({ value, unit }: WrittenAmount, { unit: own, quantity }: Measure): string {
  if (!unit) return own === 'kb/d' && value >= 1e5 ? 'barrels a day' : own;
  const daily = quantity === 'rate' && !isDaily(unit) ? `${unit} a day` : unit;
  // "70 dollars" for a price a barrel, and "thousand barrels a day" for kb/d.
  return own.startsWith(`${unit}/`) || convert(1, daily, own) === 1 ? own : daily;
}

/** "Did Nigeria produce 1.8 million barrels a day in June?" */
export function claim(
  view: SeriesView,
  month: string,
  amount: WrittenAmount,
  context: Context,
): Draft | null {
  const { measure } = view;
  const own = view.points.get(month);
  if (!own) return withoutFigure(view, month);
  const unit = unitMeant(amount, measure);
  const asked = viewIn(view, unit);
  const value = asked?.points.get(month)?.value;
  if (!asked || value === undefined) return null;

  const { value: written, decimals } = amount;
  const isExact = isWithin(written, value, 1e-6 * Math.abs(value));
  // People round to what they can remember, but 1.72 million is not "2 million".
  const isRight =
    isExact ||
    (Number(value.toFixed(decimals)) === written && isWithin(written, value, 0.04 * value));
  const said = figure(written, unit, decimals);
  const published = resultText(point(view, month));
  const answer = resultText(point(asked, month));
  return reply(
    {
      title: `${isExact ? 'Yes' : isRight ? 'Yes, rounded' : 'No'}. ${upperFirst(subjectOf(view))}: ${answer} in ${formatPeriod(month)}`,
      reading: `Whether ${subjectOf(view, month)}${month === view.latest ? ', the latest published month,' : ''} was ${said}.`,
      views: [view],
      months: [month],
      blocks: [
        statOf(measure, own),
        ...(asked === view
          ? []
          : [textOf('In the unit of the question', `${published} is ${answer}.`)]),
        ...(measure.quantity === 'rate' && amount.unit && !isDaily(amount.unit)
          ? [
              textOf(
                'How the amount was read',
                `The published figure is an average for each day, so ${figure(written, amount.unit, decimals)} is read as an amount a day.`,
              ),
            ]
          : []),
      ],
      passages: isRight ? [] : passagesOn(measure.id, 'news', month),
    },
    context,
  );
}

/** "Is 1,500 kb/d the same as 1.5 million barrels a day?" The links go to the terms for units. */
export function equal(
  first: WrittenAmount,
  second: WrittenAmount,
  links: Draft['links'],
  context: Context,
): Draft | null {
  const [from = '', to = ''] = [first.unit, second.unit];
  const value = convert(first.value, from, to);
  const terms = context.data.glossary.filter(({ id }) =>
    links?.some(({ to: page }) => page === `glossary/${id}`),
  );
  if (value === undefined || !terms.length) return null;
  const isEqual =
    Number(value.toFixed(second.decimals)) === second.value ||
    Number(convert(second.value, to, from)?.toFixed(first.decimals)) === first.value;
  // Only the decimals that the figure needs: 1.5 and not 1.500.
  const decimals = isEqual ? second.decimals : (/\.(\d+)/.exec(String(value))?.[1]?.length ?? 0);
  const written = figure(first.value, from, first.decimals);
  const answer = figure(value, to, Math.min(decimals, 3));
  return reply(
    {
      title: `${isEqual ? 'Yes' : 'No'}. ${written} is ${answer}`,
      reading: `Whether ${written} and ${figure(second.value, to, second.decimals)} are the same.`,
      blocks: [textOf('The same amount', `${written} = ${answer}`)],
      cites: terms.flatMap(({ cites }) => cites.slice(0, 2)),
      links,
    },
    context,
  );
}

/** "Why was the figure for July revised?", "which months are provisional?" */
export function status(
  view: SeriesView,
  wanted: 'revised' | 'provisional',
  time: string,
  context: Context,
): Draft | null {
  const { points } = view;
  const isMonth = time.length > 4;
  if (isMonth && !points.has(time)) return withoutFigure(view, time);
  const published = view.months.filter((month) => month.startsWith(time) && points.has(month));
  const marked = published.filter((month) => points.get(month)?.status === wanted);
  const isSo = marked.length > 0;
  // The notes on the months that are listed are the ones to read.
  const months = isSo ? marked : published;
  if (!months.length) return null;
  const results = months.map((month) => point(view, month));
  const [only] = results;
  const isRevised = wanted === 'revised';
  const now = isMonth && only && isSo && isRevised ? `. It is now ${resultText(only)}` : '';
  return reply(
    {
      title: `${upperFirst(subjectOf(view))}: ${formatPeriods(months)} ${months.length > 1 ? 'are' : 'is'} ${isSo ? '' : 'not marked as '}${wanted}${now}`,
      reading: `Which figures for ${subjectOf(view, time)} are ${wanted}.`,
      operation: isMonth ? 'describe' : 'list',
      views: [view],
      // The answer is about all of the year that was asked for.
      months: time ? monthsOf(time) : months,
      // Of a hundred months without a mark, the newest are enough.
      blocks: [monthsTable('The months', isSo ? results : results.slice(-3), context)],
      passages: isSo && !isRevised ? [also.provisional] : [],
    },
    context,
  );
}

/** "Why do the parts not add up to the total?" */
export function balance(
  { total, parts, tolerance, exceptions }: Entity.Balance,
  asked: string | undefined,
  context: Context,
): Draft | null {
  const views = [total, ...parts].flatMap((id) => context.measures.get(id) ?? []);
  const [whole, ...others] = views;
  const month =
    asked ?? whole?.months.findLast((own) => views.every(({ points }) => points.has(own)));
  if (!whole || !month) return null;
  const absent = views.find(({ points }) => !points.has(month));
  if (absent) return withoutFigure(absent, month);
  const sum = add(others.map((view) => point(view, month)));
  const given = point(whole, month);
  const [a, b] = [sum.value ?? 0, given.value ?? 0];
  const { absolute = 0, relative = 0 } = tolerance;
  const isEqual = isWithin(a, b, Math.max(absolute, relative * b));
  const note = exceptions.find(({ period }) => period === month)?.note ?? '';
  return reply(
    {
      title: `${isEqual ? 'Yes, they add up' : 'No, they do not add up exactly'} in ${formatPeriod(month)}`,
      reading: `Whether ${listOf(others.map((view) => subjectOf(view)))} make up ${subjectOf(whole, month)}${asked ? '' : ', the latest month with all of them'}.`,
      views,
      months: [month],
      blocks: [
        textOf(
          'The sum',
          `The parts come to ${resultText(sum)}, and the source gives ${resultText(given)} for ${subjectOf(whole)}.${isEqual ? '' : ` ${note} The publisher does not explain it. This site shows each figure as printed.`}`,
        ),
        monthsTable('The figures', [sum, given], context),
      ],
    },
    context,
  );
}
