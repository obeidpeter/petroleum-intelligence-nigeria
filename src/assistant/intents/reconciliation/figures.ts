// What the records say about single figures: whether an amount is right, whether a figure was
// revised, and whether the parts of a total add up to it.
import { convert, digitsFor } from '../../../shared/conversion.ts';
import { formatNumber } from '../../../shared/format.ts';
import type { Measure } from '../../../shared/measures.ts';
import { formatPeriod, formatPeriods } from '../../../shared/periods.ts';
import { isWithin } from '../../../shared/tolerance.ts';
import type { Entity } from '../../../shared/types.ts';
import type { Context, Draft, SeriesView } from '../../contract.ts';
import { addUp, point, viewIn } from '../../engine/index.ts';
import { monthsTable, statOf, prose } from '../../respond/blocks.ts';
import { figure, listOf, textOf, capital, lowerFirst } from '../../respond/words.ts';
import type { WrittenAmount } from '../../taggers/units/read.ts';
import { differ, pairOf } from './differ.ts';
import { also, passagesOn } from './passages.ts';
import { monthsOf, replyTo, subjectOf } from './reply.ts';
import { withoutFigure } from '../uncovered/missing.ts';

const isDaily = (unit: string): boolean => /( a day|\/d)$/.test(unit);

/** The unit that an amount is meant in. People leave out "a day", and "barrels" after "million". */
function unitMeant({ value, unit }: WrittenAmount, { unit: own, quantity }: Measure): string {
  if (!unit) return own === 'kb/d' && value >= 1e5 ? 'barrels a day' : own;
  const daily = quantity === 'rate' && !isDaily(unit) ? `${unit} a day` : unit;
  // "70 dollars" for a price a barrel, and "thousand barrels a day" for kb/d.
  return own.startsWith(`${unit}/`) || convert(1, daily, own) === 1 ? own : daily;
}

/**
 * People round to what they can remember, but nobody calls 1.72 million "2 million". A figure is
 * rounded as the site prints it, with `digits`: toFixed() makes 1,697.04 of 1,697.045.
 */
function verdictOn({ value, decimals }: WrittenAmount, right: number, digits = 9): string {
  const share = Math.abs(value / right - 1);
  if (share < 1e-6) return 'Yes';
  const isRounded = formatNumber(right, decimals) === formatNumber(value, decimals);
  if (share >= 0.04 || !isRounded) return 'No';
  return decimals < digits ? 'Yes, rounded' : 'Yes';
}

/** "Did Nigeria produce 1.8 million barrels a day in June?" */
export function claimIn(
  view: SeriesView,
  month: string,
  amount: WrittenAmount,
  ctx: Context,
): Draft | null {
  const { measure } = view;
  const own = view.points.get(month);
  if (!own) return withoutFigure(view, month);
  const unit = unitMeant(amount, measure);
  const asked = viewIn(view, unit);
  const value = asked?.points.get(month)?.value;
  if (!asked || value === undefined) return null;

  const verdict = verdictOn(amount, value, asked.measure.digits);
  // The amount can be the reconciled figure, which the annual report has.
  const [, other = 0] = pairOf(view, month, ctx);
  if (verdict === 'No' && verdictOn(amount, convert(other, measure.unit, unit) ?? 0) !== 'No')
    return differ({ view, time: month, isChoice: false }, ctx);
  const said = figure(amount.value, unit, amount.decimals);
  const published = textOf(point(view, month));
  const answer = textOf(point(asked, month));
  return replyTo(
    {
      title: `${verdict}. ${capital(subjectOf(view))}: ${answer} in ${formatPeriod(month)}`,
      reading: `Whether ${subjectOf(view, month)}${month === view.latest ? ', the latest published month,' : ''} was ${said}.`,
      views: [view],
      months: [month],
      blocks: [
        statOf(measure, own),
        ...(asked === view ? [] : [prose('In the unit asked for', `${published} is ${answer}.`)]),
        ...(measure.quantity === 'rate' && amount.unit && !isDaily(amount.unit)
          ? [
              prose(
                'How the amount was read',
                `The published figure is an average for each day, so ${figure(amount.value, amount.unit, amount.decimals)} is read as an amount a day.`,
              ),
            ]
          : []),
      ],
      passages: verdict === 'No' ? passagesOn(measure.id, 'news', month) : [],
    },
    ctx,
  );
}

/** "Crude 1,513.43 kb/d, condensate 174.28 kb/d: is this correct?" */
export function claimsIn(
  claims: readonly (readonly [view: SeriesView, amount: WrittenAmount])[],
  month: string,
  ctx: Context,
): Draft | null {
  const drafts = claims.flatMap(([view, amount]) => claimIn(view, month, amount, ctx) ?? []);
  if (drafts.length < claims.length || drafts.some(({ kind }) => kind !== 'answer')) return null;
  const wrong = drafts.filter(({ title }) => title.startsWith('No'));
  const when = ` in ${formatPeriod(month)}`;
  const isMixed = wrong.length > 0 && wrong.length < drafts.length;
  const lines = drafts.map((draft, at) => {
    const { value, unit = '', decimals } = claims[at]![1];
    const line = draft.title.replace(/^[^.]+\. /, '').replace(when, '');
    const own = isMixed && wrong.includes(draft) ? `, not ${figure(value, unit, decimals)}` : '';
    return `${at ? lowerFirst(line) : line}${own}`;
  });
  const verdict = isMixed ? 'Not all of it' : wrong.length ? 'No' : 'Yes';
  return replyTo(
    {
      title: `${verdict}. ${lines.join('; ')}${when}`,
      reading: drafts.map(({ reading }) => reading).join(' '),
      views: claims.map(([view]) => view),
      months: [month],
      blocks: drafts.flatMap(({ blocks = [] }) => blocks),
    },
    ctx,
  );
}

/** "Is 1,500 kb/d the same as 1.5 million barrels a day?" The links go to the terms for units. */
export function equal(
  first: WrittenAmount,
  second: WrittenAmount,
  links: Draft['links'],
  ctx: Context,
): Draft | null {
  const [from = '', to = ''] = [first.unit, second.unit];
  const value = convert(first.value, from, to);
  const terms = ctx.data.glossary.filter(({ id }) =>
    links?.some(({ to: page }) => page === `glossary/${id}`),
  );
  if (value === undefined || !terms.length) return null;
  const back = verdictOn(first, convert(second.value, to, from) ?? 0);
  const verdict = back === 'No' ? verdictOn(second, value) : back;
  const written = figure(first.value, from, first.decimals);
  const answer = figure(value, to, verdict === 'Yes' ? second.decimals : digitsFor(value));
  return replyTo(
    {
      title: `${verdict}. ${written} is ${answer}`,
      reading: `Whether ${written} and ${figure(second.value, to, second.decimals)} are the same.`,
      blocks: [prose('The same amount', `${written} = ${answer}`)],
      cites: terms.flatMap(({ cites }) => cites.slice(0, 2)),
      links,
    },
    ctx,
  );
}

/** "Why was the figure for July revised?", "which months are provisional?" */
export function statusOf(
  view: SeriesView,
  wanted: 'revised' | 'provisional',
  time: string,
  ctx: Context,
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
  const now = isMonth && only && isSo && isRevised ? `. It is now ${textOf(only)}` : '';
  return replyTo(
    {
      title: `${capital(subjectOf(view))}: ${formatPeriods(months)} ${months.length > 1 ? 'are' : 'is'} ${isSo ? '' : 'not marked as '}${wanted}${now}`,
      reading: `Which figures for ${subjectOf(view, time)} are ${wanted}.`,
      operation: isMonth ? 'describe' : 'list',
      views: [view],
      // The answer is about all of the year that was asked for.
      months: time ? monthsOf(time) : months,
      // Of a hundred months without a mark, the newest are enough.
      blocks: [monthsTable('The months', isSo ? results : results.slice(-3), ctx)],
      passages: isSo && !isRevised ? [also.provisional] : [],
    },
    ctx,
  );
}

/** "Why do the parts not add up to the total?" */
export function balance(
  { total, parts, tolerance, exceptions }: Entity.Balance,
  asked: string | undefined,
  ctx: Context,
): Draft | null {
  const views = [total, ...parts].flatMap((id) => ctx.measures.get(id) ?? []);
  const [whole, ...others] = views;
  const month =
    asked ?? whole?.months.findLast((own) => views.every(({ points }) => points.has(own)));
  if (!whole || !month) return null;
  const absent = views.find(({ points }) => !points.has(month));
  if (absent) return withoutFigure(absent, month);
  const sum = addUp(others.map((view) => point(view, month)));
  const given = point(whole, month);
  const [a, b] = [sum.value ?? 0, given.value ?? 0];
  const { absolute = 0, relative = 0 } = tolerance;
  const isEqual = isWithin(a, b, Math.max(absolute, relative * b));
  const note = exceptions.find(({ period }) => period === month)?.note ?? '';
  return replyTo(
    {
      title: `${isEqual ? 'Yes, they add up' : 'No, they do not add up exactly'} in ${formatPeriod(month)}`,
      reading: `Whether ${listOf(others.map((view) => subjectOf(view)))} make up ${subjectOf(whole, month)}${asked ? '' : ', the latest month with all of them'}.`,
      views,
      months: [month],
      blocks: [
        prose(
          'The sum',
          `The parts come to ${textOf(sum)}, and the source gives ${textOf(given)} for ${subjectOf(whole)}.${isEqual ? '' : ` ${note} The publisher does not explain it. This site shows each figure as printed.`}`,
        ),
        monthsTable('The figures', [sum, given], ctx),
      ],
    },
    ctx,
  );
}
