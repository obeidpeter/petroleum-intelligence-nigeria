// What may follow the "?" in the address of the explorer. The worker reads it with these, and the
// script keeps in the address what the reader chooses.
import { isPeriod, formatPeriod } from '../../../shared/periods.ts';
import type { ChartMode } from '../../components/chart/figures.ts';
import {
  manyOf,
  oneOf,
  onlyOne,
  quote,
  type Parameter,
  type Parameters,
  type Values,
} from '../../lib/query.ts';

/** So many lines stay apart in one chart. */
export const mostMeasures = 4;

/** What the page shows when nobody has chosen. */
export const usualMeasures = ['combined', 'crude'];

export const modes: Readonly<Record<ChartMode, string>> = {
  value: 'Value',
  index: 'Index',
  yoy: 'Yearly change',
  mom: 'Monthly change',
};

/** What the month that is read is compared with. */
export type Against = 'yoy' | 'mom' | 'first';
export const againstNames: Readonly<Record<Against, string>> = {
  yoy: 'the same month a year earlier',
  mom: 'the month before',
  first: 'the first month shown',
};
/** The same for a field with little room. */
export const againstLabels: Readonly<Record<Against, string>> = {
  yoy: 'a year earlier',
  mom: 'a month earlier',
  first: 'the first month',
};

export const views = { chart: 'Chart', table: 'Table' };

/** The first and the last month that any measure on record has. */
export interface Span {
  first: string;
  last: string;
}

/** The names of all measures by their ids, and the months that they cover together. */
export const explorerParameters = (names: Readonly<Record<string, string>>, span: Span) =>
  ({
    s: measureList(names),
    from: openMonth('first month', 'the first month of the measures', span),
    to: openMonth('last month', 'the newest month of the measures', span),
    mode: oneOf({ what: 'way to show the figures', options: modes, usual: 'value' }),
    month: openMonth('month to compare', 'the newest month that all measures have', span),
    with: oneOf({ what: 'month to compare with', options: againstLabels, usual: 'yoy' }),
    view: oneOf({ what: 'view', options: views, usual: 'chart' }),
    zero: oneOf({
      what: 'start of the axis',
      options: { '': 'the axis from near the lowest figure', '1': 'the axis from zero' },
      usual: '',
    }),
  }) satisfies Parameters;

export type ExplorerParameters = ReturnType<typeof explorerParameters>;
export type ExplorerValues = Values<ExplorerParameters>;

/** An empty field means the usual measures, so an empty list needs a word of its own. */
const nothing = 'none';

function measureList(names: Readonly<Record<string, string>>): Parameter<readonly string[]> {
  const list = manyOf({
    what: 'measure',
    options: names,
    usual: usualMeasures.filter((id) => Object.hasOwn(names, id)),
    most: mostMeasures,
  });
  return {
    ...list,
    read: (asked) => (asked.join() === nothing ? { value: [] } : list.read(asked)),
    write: (value) => (value.length ? value : nothing),
  };
}

/**
 * A month, or none: then the page takes the first or the newest one of the measures, also when a
 * newer one comes out. `otherwise` says which.
 */
const openMonth = (what: string, otherwise: string, { first, last }: Span): Parameter<string> => ({
  usual: '',
  read(asked) {
    const [word = ''] = asked;
    if (isPeriod(word) && word >= first && word <= last)
      return onlyOne(asked, what, word, formatPeriod(word));
    const why = isPeriod(word)
      ? `The link asks for ${formatPeriod(word)} as the ${what}. The figures run from ${formatPeriod(first)} to ${formatPeriod(last)}.`
      : `The link asks for ${quote(word)} as the ${what}. That is not a month.`;
    return { value: '', notice: `${why} The page uses ${otherwise}.` };
  },
  write: (value) => value,
});
