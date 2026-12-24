import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { formatCount, formatList } from '../../../shared/format.ts';
import type { Query } from '../../../shared/links.ts';
import {
  addMonths,
  formatPeriod,
  formatPeriods,
  formatPeriodSpan,
} from '../../../shared/periods.ts';
import { hasFigure, sharedMonths, type ShownMeasure } from '../../../shared/shown.ts';
import { courseOf, describeCourse } from '../../../shared/summary.ts';
import { nameInText } from '../../../shared/words.ts';
import { Button, LinkButton } from '../../components/button/button.tsx';
import { ChartTable } from '../../components/chart/chart-table.tsx';
import { Chart } from '../../components/chart/chart.tsx';
import type { ChartFigures } from '../../components/chart/figures.ts';
import { Comparison } from '../../components/comparison/comparison.tsx';
import { LineKey } from '../../components/line-key/line-key.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { Empty } from '../../components/message/message.tsx';
import { againstNames, type ExplorerValues } from './parameters.ts';
import { hasSomething, notesOn, type Compared, type Range } from './view.ts';

interface Props {
  title: string;
  measures: readonly ShownMeasure[];
  figures: ChartFigures;
  range: Range;
  compared: Compared;
  values: ExplorerValues;
  change: (part: Partial<ExplorerValues>) => void;
  queryWith: (part: Partial<ExplorerValues>) => Query;
}

/**
 * The chart, then one month against another one. When the reader wants a table, or when there is
 * nothing to draw, the comparison comes first, because it is what the first screen has room for.
 */
export function Figures(props: Props) {
  const { title, measures, figures, range, compared, values, queryWith } = props;
  const { month, against, rows, lines } = compared;
  const isDrawn = hasSomething(figures) && values.view === 'chart';
  return (
    <>
      {isDrawn && <Drawing {...props} />}
      <Comparison
        rows={rows}
        month={month}
        against={against}
        lines={lines}
        caption={captionOf(month, against, values)}
        showCaption
      />
      <NewestOfEach {...props} />
      <NotesOnMonths measures={measures} months={[month, ...(against ? [against] : [])]} />
      {isDrawn && (
        <ul class="explore-course" role="list">
          {measures.map((measure, index) => (
            <li key={measure.id}>
              <LineKey line={lines[index] ?? 1} />
              <b>{measure.shortName}.</b> {describeCourse(courseOf(measure, range))}
            </li>
          ))}
        </ul>
      )}
      {!hasSomething(figures) && <NothingToShow {...props} />}
      {hasSomething(figures) && values.view === 'table' && (
        <MonthlyTable figures={figures} title={title} queryWith={queryWith} />
      )}
    </>
  );
}

/** A press on the chart chooses the month that the table below it compares. */
function Drawing({ title, figures, compared, values, change, queryWith }: Props) {
  const { month, against } = compared;
  return (
    <div class="explore-chart">
      <Chart
        figures={figures}
        label={title}
        zero={Boolean(values.zero)}
        onZero={(zero) => change({ zero: zero ? '1' : '' })}
        month={month}
        onMonth={(period) => change({ month: period })}
        {...(against ? { compared: against } : {})}
      />
      <p class="explore-no-chart" data-without-script>
        The chart needs JavaScript.{' '}
        <SiteLink to="explore" query={queryWith({ view: 'table' })}>
          The table has the same figures
        </SiteLink>
      </p>
    </div>
  );
}

function captionOf(
  month: string,
  against: string | undefined,
  { with: kind }: Pick<ExplorerValues, 'with'>,
): string {
  const now = formatPeriod(month);
  if (against) return `${now} against ${againstNames[kind]}, ${formatPeriod(against)}`;
  return `${now}. There is no earlier month here to compare it with.`;
}

/** Measures end in different months: which month they share, and the newest one of each. */
function NewestOfEach({ measures, compared, queryWith }: Props) {
  const { shared, each } = compared.newest;
  if (new Set(each.map(({ period }) => period)).size < 2) return null;
  const toMonth = (period: string) =>
    period === compared.month ? (
      <b>{formatPeriod(period)}</b>
    ) : (
      <SiteLink to="explore" query={queryWith({ month: period })}>
        {formatPeriod(period)}
      </SiteLink>
    );
  const all =
    measures.length === 2 ? 'both measures' : `all ${formatCount(measures.length, 'measure')}`;
  return (
    <p class="explore-newest note">
      {shared ? (
        <>
          {toMonth(shared)} is the newest month that {all} have.
        </>
      ) : (
        `No month shown has a figure of ${all}.`
      )}{' '}
      Newest of each:{' '}
      {each.map(({ measure, period }, index) => (
        <span key={measure.id}>
          {index > 0 && ', '}
          {nameInText(measure)} {toMonth(period)}
        </span>
      ))}
      .
    </p>
  );
}

/** What is known about the two figures that are compared, beside them. */
function NotesOnMonths({
  measures,
  months,
}: {
  measures: readonly ShownMeasure[];
  months: readonly string[];
}) {
  const notes = notesOn(measures, months);
  if (!notes.length) return null;
  return (
    <ul class="explore-notes note" role="list">
      {notes.map(({ measure, periods, text }) => (
        <li key={measure + text}>
          <b>
            {measure}, {formatPeriods(periods)}.
          </b>{' '}
          {text}
        </li>
      ))}
    </ul>
  );
}

/** A way to show the figures that has nothing for these months, and one that has. */
function NothingToShow({ measures, figures, range, values, queryWith }: Props) {
  const { mode } = values;
  const months = formatPeriodSpan(range.from, range.to);
  const toValues = (
    <LinkButton to="explore" query={queryWith({ mode: 'value' })}>
      Show the values
    </LinkButton>
  );
  const say = (title: string, why: ComponentChildren, action: ComponentChildren = toValues) => (
    <Empty title={title} action={action}>
      {why}
    </Empty>
  );
  if (mode === 'index' && !figures.base) {
    const [first] = sharedMonths(measures);
    const ends = measures.map((measure) => {
      const own = measure.months.filter(hasFigure).map(({ period }) => period);
      return `${nameInText(measure)} from ${formatPeriodSpan(own[0] ?? range.from, own.at(-1) ?? range.to)}`;
    });
    return say(
      `These measures share no month${first ? ` from ${months}` : ''}`,
      <p>
        An index needs a month in which each of them has a figure above zero. That month is 100. On
        record are {formatList(ends)}.
      </p>,
      first ? (
        <LinkButton to="explore" query={queryWith({ from: first, to: '', month: '' })}>
          Show the index from {formatPeriod(first)}
        </LinkButton>
      ) : (
        toValues
      ),
    );
  }
  const before = mode === 'yoy' ? 'the same month a year earlier' : 'the month before';
  return say(
    `No change to show for ${months}`,
    <p>A change needs two figures: that of the month and that of {before}.</p>,
  );
}

/**
 * So many of the newest months stand in the table at first: ten years of one or two measures, five
 * of four. The page would become too large with all of them.
 */
const mostRows = (measures: number) => 12 * Math.min(10, Math.floor(20 / measures));

/** Every month in a table. The older ones of a long range come when they are asked for. */
function MonthlyTable({
  figures,
  title,
  queryWith,
}: Pick<Props, 'figures' | 'title' | 'queryWith'>) {
  const [showsAll, setShowsAll] = useState(false);
  const { periods, measures } = figures;
  const most = mostRows(measures.length);
  const isCut = !showsAll && periods.length > most;
  const shown = isCut
    ? {
        ...figures,
        periods: periods.slice(-most),
        measures: measures.map((measure) => ({
          ...measure,
          months: measure.months.slice(-most),
        })),
      }
    : figures;
  const [first = '', next = ''] = [periods[0], shown.periods[0]];
  return (
    <div class="explore-table">
      <ChartTable figures={shown} title={title} />
      {isCut && (
        <>
          <p>
            The table has the newest {most} of {periods.length} months.{' '}
            <span data-without-script>
              <SiteLink
                to="explore"
                query={queryWith({
                  view: 'table',
                  from: first,
                  to: addMonths(next, -1),
                  month: '',
                })}
              >
                Show {formatPeriodSpan(first, addMonths(next, -1))}
              </SiteLink>
            </span>
          </p>
          <Button needsScript onClick={() => setShowsAll(true)}>
            Show all {periods.length} months
          </Button>
        </>
      )}
    </div>
  );
}
