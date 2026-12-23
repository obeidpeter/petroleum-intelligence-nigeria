// A question back, when the question leaves open which figure or which months are meant. Every
// choice is a complete question that the assistant understands.
import type { Context, Draft, SeriesView } from '../../contract.ts';
import { fromTo } from '../../respond/changes.ts';
import { changeQuestionFor, listOf, nameInText, upperFirst } from '../../respond/words.ts';
import type { Measure } from '../../../shared/measures.ts';
import { addMonths, formatPeriod, formatPeriods } from '../../../shared/periods.ts';
import { askQuery, askWhichOf, offeredFor } from '../which.ts';
import type { PlanOf, Request } from './plan.ts';

const comparing = (measure: Measure, names: readonly string[]) =>
  `Compare ${nameInText(measure)} in ${listOf(names)}`;

/** "Compare oil production", without the months. */
export function askWhen({ measure, latest = '' }: SeriesView, asked?: string): Draft {
  const month = asked ?? latest;
  const others: [string, string][] = [
    ['the month before', addMonths(month, -1)],
    ['a year before', addMonths(month, -12)],
  ];
  if (month < latest) others.push(['the latest month', latest]);
  return {
    kind: 'clarify',
    title: 'Compared with what?',
    reading: `${upperFirst(nameInText(measure))}, but the question does not say what to compare ${asked ? formatPeriod(asked) : 'it'} with.`,
    query: askQuery,
    options: others.map(([label, other]) => ({
      label: `${formatPeriod(month)} and ${label}`,
      question: comparing(
        measure,
        [month, other].sort().map((own) => formatPeriod(own)),
      ),
    })),
  };
}

export function askWhat(
  { months, names }: PlanOf<'ask'>,
  { uses, isCompared, chart }: Request,
  { measures }: Context,
): Draft | null {
  const named = uses.find((span) => span.type === 'measure');
  const all = [...measures.values()].filter(({ latest }) => latest).map(({ measure }) => measure);
  const offered = offeredFor(named, all);
  const [first = '', last = ''] = [months[0], months.at(-1)];
  const questionFor = (measure: Measure) =>
    first === last
      ? chart
        ? `Chart of ${nameInText(measure)}`
        : changeQuestionFor(measure, first || (measures.get(measure.id)?.latest as string))
      : isCompared
        ? comparing(measure, names)
        : `What is the trend in ${nameInText(measure)} from ${fromTo(first, last)}?`;
  const when = first && ` for ${formatPeriods(months)}`;
  const asked = `A ${isCompared ? 'comparison' : 'change'}${when}, but the question does not say of what.`;
  return offered.length > 1 ? askWhichOf(named, offered, questionFor, asked) : null;
}
