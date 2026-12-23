// What the records say about the figures of an answer: notes on single months, and how a series is
// put together. respond() adds it to every answer, so no intent has to think of it.
import { formatPeriods } from '../../shared/periods.ts';
import type { Block, Calculation, Context, SeriesView } from '../contract.ts';
import { storedInputs } from './inputs.ts';

/** More notes than this are not read by anybody. The page of the figure has them all. */
const shown = 4;

/** "June and July 2026: ...", once for each text. */
export function notesOn(results: readonly Calculation[], { measures }: Context): Block[] {
  const views = viewsIn(results, measures);
  return (
    [
      ['Notes', 'note'],
      ['Revisions', 'revisionNote'],
    ] as const
  ).flatMap(([label, field]): Block[] => {
    const lines = views.flatMap(({ view, months }) => {
      const byText = new Map<string, string[]>();
      for (const month of months) {
        const text = view.points.get(month)?.[field];
        if (text) byText.set(text, [...(byText.get(text) ?? []), month]);
      }
      return [...byText].map(([text, own]) =>
        [views.length > 1 ? `${view.measure.name}, ` : '', formatPeriods(own), ': ', text].join(''),
      );
    });
    if (!lines.length) return [];
    const more =
      lines.length > shown ? [`There are ${lines.length - shown} more notes on these months.`] : [];
    return [{ type: 'text', label, text: [...lines.slice(0, shown), ...more].join(' ') }];
  });
}

/** How the series are put together, then how the results were worked out from them. */
export function methodOf(results: readonly Calculation[], { measures }: Context): Block[] {
  const ids = viewsIn(results, measures).flatMap(({ view }) =>
    storedInputs(view.measure.id, measures),
  );
  const methods = [...new Set(ids)].flatMap((id) => measures.get(id)?.measure.method ?? []);
  const texts = [...new Set([...methods, ...results.flatMap((result) => result.notes)])];
  return texts.length ? [{ type: 'text', label: 'Method', text: texts.join(' ') }] : [];
}

/** The measures behind the results, each with the months that went into them. */
function viewsIn(
  results: readonly Calculation[],
  measures: Context['measures'],
): { view: SeriesView; months: string[] }[] {
  const months = new Map<string, Set<string>>();
  for (const result of results)
    for (const id of result.measures)
      months.set(id, new Set([...(months.get(id) ?? []), ...result.used]));
  return [...months].flatMap(([id, own]) => {
    const view = measures.get(id);
    return view ? [{ view, months: [...own].sort() }] : [];
  });
}
