// Questions back, in the words of the question: which figure is meant, or which months.
import type { Context, Draft, SeriesView } from '../../contract.ts';
import { limitFor } from '../../respond/limits.ts';
import { questionAbout, type Asked } from '../../respond/questions.ts';
import { nameInText } from '../../respond/words.ts';
import { askQuery, askWhichOf, offeredFor } from '../which.ts';
import type { Request } from './read.ts';

const askedIn = ({ times, without, tasks, by }: Request): Asked => ({
  periods: times.flatMap(({ value }) => value ?? []),
  without,
  tasks,
  ...(by ? { by } : {}),
});

/** "The highest month in 2025": of what? */
export function askWhichMeasure(request: Request, { measures }: Context): Draft | null {
  const { measure, tasks } = request;
  const isPossible = (view: SeriesView) =>
    tasks.every(
      ({ name, limit }) =>
        (name !== 'sum' || /^(rate|volume)$/.test(view.measure.quantity)) &&
        (!limit || limitFor(view, limit, view.months)),
    );
  const views = [...measures.values()].filter(isPossible);
  const offered = offeredFor(
    measure,
    views.map((view) => view.measure),
  );
  return offered.length > 1
    ? askWhichOf(measure, offered, (own) => questionAbout(own, askedIn(request)))
    : null;
}

/** "Total oil production", but over which months? */
export function askWhen(request: Request, { measure, latest = '' }: SeriesView): Draft {
  const year = Number(latest.slice(0, 4));
  const option = (label: string, change: Partial<Asked>) => ({
    label,
    question: questionAbout(measure, { ...askedIn(request), ...change }) ?? '',
  });
  return {
    kind: 'clarify',
    title: 'For which months?',
    reading: `The total for ${nameInText(measure)}, but the question does not say over which months.`,
    query: askQuery,
    options: [
      ...[year, year - 1]
        .map(String)
        .map((label) => option(label, { periods: [{ form: 'span', from: '', to: '', label }] })),
      option('Every year', { by: 'year' }),
    ],
  };
}
