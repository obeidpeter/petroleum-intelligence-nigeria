// What the records say about the figures of an answer: notes on single months, and how a series is
// put together. respond() adds it to every answer, so no intent has to think of it.
import { formatPeriods } from '../../shared/periods.ts';
import type { Block, Calculation, Context, SeriesView } from '../contract.ts';
import { storedInputs } from './inputs.ts';
import { prose } from './blocks.ts';
import { unique } from '../../shared/unique.ts';

/** More notes than this are not read by anybody. */
const mostShown = 4;

/** "There are 3 more notes on these months." The page of the figure has them all. */
const countOf = (notes: number, more: string, months: string) =>
  `There ${notes === 1 ? `is one ${more}note` : `are ${notes} ${more}notes`} on ${months} months.`;

/** "June and July 2026: ...", once for each text, and without what the reply has already said. */
export function notesOn(
  results: readonly Calculation[],
  { measures }: Context,
  said: readonly Block[] = [],
): Block[] {
  const told = said.flatMap((block) =>
    block.type === 'text'
      ? block.text
      : block.type === 'list'
        ? block.items.map(({ text }) => text)
        : [],
  );
  const views = viewsIn(results, measures);
  return (
    [
      ['Notes', 'note'],
      ['Revisions', 'revisionNote'],
    ] as const
  ).flatMap(([label, field]): Block[] => {
    const lines = views.flatMap(({ view, months, main }) => {
      const byText = new Map<string, string[]>();
      for (const month of months) {
        const text = view.points.get(month)?.[field];
        if (text && !told.some((words) => words.includes(text)))
          byText.set(text, [...(byText.get(text) ?? []), month]);
      }
      const name = views.length > 1 ? `${view.measure.name}, ` : '';
      return [...byText].map(([text, own]) => ({
        isMain: own.some((month) => main.has(month)),
        text: `${name}${formatPeriods(own)}: ${text}`,
      }));
    });
    const texts = lines
      .filter(({ isMain }) => isMain)
      .slice(0, mostShown)
      .map(({ text }) => text);
    const others = lines.length - texts.length;
    if (others)
      texts.push(
        texts.length ? countOf(others, 'more ', 'these') : countOf(others, '', 'the other'),
      );
    return texts.length ? [prose(label, texts.join(' '))] : [];
  });
}

/** How the series are put together, then how the results were worked out from them. */
export function methodOf(results: readonly Calculation[], { measures }: Context): Block[] {
  const ids = viewsIn(results, measures).flatMap(({ view }) =>
    storedInputs(view.measure.id, measures),
  );
  const methods = unique(ids).flatMap((id) => measures.get(id)?.measure.method ?? []);
  const texts = unique([...methods, ...results.flatMap((result) => result.notes)]);
  return texts.length ? [prose('Method', texts.join(' '))] : [];
}

/**
 * The measures behind the results, each with the months that went into them, and the main ones
 * among these: the months of the highest figure, and otherwise all.
 */
function viewsIn(
  results: readonly Calculation[],
  measures: Context['measures'],
): { view: SeriesView; months: string[]; main: ReadonlySet<string> }[] {
  return unique(results.flatMap((result) => result.measures)).flatMap((id) => {
    const view = measures.get(id);
    const own = results.filter((result) => result.measures.includes(id));
    const months = unique(own.flatMap(({ used }) => used)).sort();
    const main = new Set(own.flatMap(({ used, months: these = used }) => these));
    return view ? [{ view, months, main }] : [];
  });
}
