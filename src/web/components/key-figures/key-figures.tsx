import type { ComponentChildren } from 'preact';
import { changeSince } from '../../../shared/change.ts';
import { formatChange, formatNumber, formatPercentChange } from '../../../shared/format.ts';
import type { Query } from '../../../shared/links.ts';
import { formatPeriod, parsePeriod } from '../../../shared/periods.ts';
import { FigureMonth, FigureValue } from '../figure/figure.tsx';
import { lineClass, type LineNumber } from '../line-key/lines.ts';
import { SiteLink } from '../link/site-link.tsx';
import { YearScale } from '../year-scale/year-scale.tsx';
import {
  toPath,
  trendHeight,
  trendLine,
  trendWidth,
  type TrendMonth,
  type TrendPoint,
} from './trend-line.ts';

export interface KeyFigure {
  id: string;
  name: string;
  /** What it counts, in a few words: "all gas, as a daily rate". */
  note?: ComponentChildren;
  /** Where its months can be seen one by one. */
  link: { to: string; query?: Query };
  /** The unit of the values below. */
  unit: string;
  digits: number;
  line: LineNumber;
  /** In order. They can begin before the trend does, so that a year earlier can be compared. */
  months: readonly TrendMonth[];
  source: ComponentChildren;
}

interface Props {
  /** Says what the table holds. Screen readers read it first. */
  caption: string;
  figures: readonly KeyFigure[];
  /** The calendar of the trend lines: whole years, from a January to a December. */
  from: string;
  to: string;
}

/** The newest national figures: value, month, status, source, trend and both changes of each. */
export const KeyFigures = ({ caption, figures, from, to }: Props) => (
  // The roles keep it a table for screen readers when phones show each row as a block.
  <table class="key-figures" role="table">
    <caption class="sr">{caption}</caption>
    <thead role="rowgroup">
      <tr role="row">
        <th scope="col" role="columnheader">
          Measure
        </th>
        <th scope="col" role="columnheader" class="key-figures-trend">
          <span class="sr">
            Trend, {formatPeriod(from)} to {formatPeriod(to)}
          </span>
          <YearScale from={from} to={to} />
        </th>
        <th scope="col" role="columnheader" class="num">
          Newest month
        </th>
        <th scope="col" role="columnheader">
          Month, status and source
        </th>
        <th scope="col" role="columnheader" class="num">
          Change from the month before
        </th>
        <th scope="col" role="columnheader" class="num">
          Change from a year earlier
        </th>
      </tr>
    </thead>
    <tbody role="rowgroup">
      {figures.map((figure) => (
        <Row figure={figure} from={from} to={to} key={figure.id} />
      ))}
    </tbody>
  </table>
);

function Row({ figure, from, to }: { figure: KeyFigure; from: string; to: string }) {
  const { name, note, link, unit, digits, line, months, source } = figure;
  const newest = months.filter(({ value }) => value !== null).at(-1);
  return (
    <tr role="row">
      <th scope="row" role="rowheader" class="key-figures-name">
        <SiteLink {...link} class="plain">
          {name}
        </SiteLink>
        {note && <small>{note}</small>}
      </th>
      <td role="cell" class="key-figures-trend">
        <Trend months={months} from={from} to={to} line={line} digits={digits} />
      </td>
      {newest ? (
        <>
          <td role="cell" class="key-figures-value num">
            <FigureValue {...newest} unit={unit} digits={digits} />
          </td>
          <td role="cell" class="key-figures-month">
            <FigureMonth {...newest} />
            <small>{source}</small>
          </td>
        </>
      ) : (
        <>
          <td role="cell" class="key-figures-value num">
            <span class="figure-none">no figure</span>
          </td>
          <td role="cell" class="key-figures-month">
            No month is on record
            <small>{source}</small>
          </td>
        </>
      )}
      {[1, 12].map((monthsBefore) => (
        <td role="cell" class="key-figures-change num" key={monthsBefore}>
          {newest && (
            <ChangeText months={months} at={newest.period} before={monthsBefore} digits={digits} />
          )}
        </td>
      ))}
    </tr>
  );
}

interface ChangeProps {
  months: readonly TrendMonth[];
  /** The month that is compared: YYYY-MM. */
  at: string;
  /** 1 for the month before, 12 for a year earlier. */
  before: number;
  digits: number;
}

/** A change with its sign, the same in percent, and the month it is from. */
export function ChangeText({ months, at, before, digits }: ChangeProps) {
  const change = changeSince(months, at, before);
  if (!change) return <small>no figure to compare</small>;
  return (
    <>
      <b>{formatChange(change.by, digits)}</b>{' '}
      <small>
        {change.percent !== undefined && `${formatPercentChange(change.percent)} `}from{' '}
        {/* The month and its year stay on one line. */}
        {formatPeriod(change.from, 'short').replace(' ', '\u00a0')}
      </small>
    </>
  );
}

interface TrendProps {
  months: readonly TrendMonth[];
  from: string;
  to: string;
  line: LineNumber;
  digits: number;
}

/** A small fixed line. It says its lowest and highest month to screen readers. */
export function Trend({ months, from, to, line, digits }: TrendProps) {
  const trend = trendLine(months, from, to);
  if (!trend) return null;
  const { parts, alone, end, waits, first, lowest, highest } = trend;
  const [endX, endY] = end.point;
  const words = ({ value, period }: typeof lowest) =>
    `${formatNumber(value, digits)} in ${formatPeriod(period)}`;
  return (
    <svg
      class={`key-figures-line ${lineClass(line)}`}
      viewBox={`0 0 ${trendWidth} ${trendHeight}`}
      role="img"
      aria-label={`${formatPeriod(first)} to ${formatPeriod(end.period)}: lowest ${words(lowest)}, highest ${words(highest)}`}
    >
      <path class="key-figures-years" d={yearLines(from, to)} />
      {parts.map(({ provisional, points }) => {
        const path = toPath(points);
        return provisional ? (
          <g key={path}>
            <path d={path} stroke="currentColor" stroke-width="3.6" />
            <path d={path} class="key-figures-hollow" />
          </g>
        ) : (
          <path d={path} stroke="currentColor" stroke-width="2" key={path} />
        );
      })}
      {alone.map(([cx, cy]) => (
        <circle cx={cx} cy={cy} r="1.6" fill="currentColor" key={cx} />
      ))}
      {waits && <path class="key-figures-waiting" d={`M${endX + 6} ${endY}H${trendWidth - 2}`} />}
      <circle
        cx={endX}
        cy={endY}
        r="3.6"
        stroke="currentColor"
        stroke-width="2"
        class={end.provisional ? 'key-figures-open' : 'key-figures-full'}
      />
    </svg>
  );
}

/** A line at the start of each year and one at the end. */
function yearLines(from: string, to: string): string {
  const years = parsePeriod(to).year - parsePeriod(from).year + 1;
  const edges = Array.from({ length: years + 1 }, (_, index): TrendPoint => {
    const x = (index * trendWidth) / years;
    return [index === years ? x - 0.5 : x + 0.5, 0];
  });
  return edges.map(([x]) => `M${x} 0V${trendHeight}`).join('');
}
