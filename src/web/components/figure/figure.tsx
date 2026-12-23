import type { ComponentChildren } from 'preact';
import { formatNumber } from '../../../shared/format.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { StatusWord } from '../status/status.tsx';

interface ValueProps {
  /** Null when there is no figure. The status says why. */
  value: number | null;
  unit: string;
  digits: number;
  status: MonthStatus;
}

/** The number and its unit, or in words why there is none. */
export const FigureValue = ({ value, unit, digits, status }: ValueProps) =>
  value === null ? (
    <span class="figure-none">
      {/* A month with a status such as "reported" and no figure would be a mistake in the data. */}
      <StatusWord status={status === 'not_yet_published' ? status : 'missing'} />
    </span>
  ) : (
    <span class="figure-value">
      {formatNumber(value, digits)} <small>{unit}</small>
    </span>
  );

/** The month of a figure and how final it is. */
export const FigureMonth = ({ period, status }: { period: string; status: MonthStatus }) => (
  <>
    <b>{formatPeriod(period)}</b>, <StatusWord status={status} />
  </>
);

interface Props extends ValueProps {
  /** YYYY-MM. */
  period: string;
  /** Links to where the figure comes from. */
  source: ComponentChildren;
  /** What the figure is, when no heading or row says it. */
  name?: ComponentChildren;
}

/** One official figure with what a reader needs to judge and cite it. */
export const Figure = ({ name, period, source, ...value }: Props) => (
  <div>
    {name && <p class="figure-name">{name}</p>}
    <p>
      <FigureValue {...value} />
    </p>
    <p class="figure-about">
      {/* Without a figure the status already stands in its place. */}
      {value.value === null ? (
        <b>{formatPeriod(period)}</b>
      ) : (
        <FigureMonth period={period} status={value.status} />
      )}
    </p>
    <p class="figure-about">{source}</p>
  </div>
);
