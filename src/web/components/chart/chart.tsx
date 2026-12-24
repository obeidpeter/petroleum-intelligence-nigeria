import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { formatPeriod } from '../../../shared/periods.ts';
import { Button } from '../button/button.tsx';
import { LineKey, LineLegend } from '../line-key/line-key.tsx';
import { lineClass } from '../line-key/lines.ts';
import { Empty } from '../message/message.tsx';
import { StatusWord } from '../status/status.tsx';
import type { ChartFigures, PlottedMeasure } from './figures.ts';
import { Picture } from './picture.tsx';
import { framesOf, planFrames } from './plan.ts';
import type { Plot } from './plot.ts';
import { useSize } from './size.ts';
import {
  describeRange,
  newestMonth,
  notesFor,
  reasonsFor,
  sayMonth,
  sharedStatus,
  speakMonth,
  startsAboveZero,
} from './words.ts';

export interface ChartProps {
  /** From showMeasures(). */
  figures: ChartFigures;
  /** What it shows, for those who cannot see it: "Oil and condensate, crude oil". */
  label: string;
  /** Every axis starts at zero. Without onZero the chart keeps this itself. */
  zero?: boolean;
  onZero?: (zero: boolean) => void;
  /** The month that is read: YYYY-MM. Without onMonth the chart keeps this itself. */
  month?: string;
  onMonth?: (month: string) => void;
  /** A month that the one that is read is compared with. It gets a line too. */
  compared?: string;
  /** A small plot for each measure, side by side, all with one scale from zero. */
  panels?: boolean;
  /** Leaves out what the forms of the lines mean, when the page says so already. */
  noLegend?: boolean;
  /** Stands beside the button for the axis, such as a link to the explorer. */
  children?: ComponentChildren;
}

/**
 * Lines for one to four measures. Those of one unit share a plot, and the plots share a calendar.
 * It needs a script to draw them. Before that it shows the newest figures. It is an ordinary
 * component for use in an island; chart.island.tsx has it with its table, files and citation.
 */
export function Chart({
  figures,
  label,
  zero,
  onZero,
  month,
  onMonth,
  compared,
  panels = false,
  noLegend = false,
  children,
}: ChartProps) {
  const root = useRef<HTMLDivElement>(null);
  const size = useSize(root, '.chart-plot');
  const [ownZero, setOwnZero] = useState(zero ?? false);
  const [ownMonth, setOwnMonth] = useState(month);
  const [pointed, setPointed] = useState<number>();

  const isZero = onZero ? (zero ?? false) : ownZero;
  const { periods } = figures;
  const wanted = periods.indexOf((onMonth ? month : ownMonth) ?? '');
  const chosen = useMemo(() => (wanted < 0 ? newestMonth(figures) : wanted), [figures, wanted]);
  const read = pointed !== undefined && pointed < periods.length ? pointed : chosen;

  const canStartAtZero = useMemo(
    () => startsAboveZero(framesOf(figures, { panels })),
    [figures, panels],
  );
  const frames = useMemo(
    () => framesOf(figures, { panels, zero: isZero }),
    [figures, panels, isZero],
  );
  const plots = useMemo(
    () => size && planFrames(frames, periods, { ...size, panels, compared }),
    [size, frames, periods, panels, compared],
  );

  if (!frames.length) return <NothingToDraw figures={figures} />;

  const choose = (index: number) => {
    const period = periods[Math.max(0, Math.min(periods.length - 1, index))];
    if (!period) return;
    setPointed(undefined);
    setOwnMonth(period);
    onMonth?.(period);
  };
  const setZero = () => {
    setOwnZero(!isZero);
    onZero?.(!isZero);
  };
  const isDrawn = plots !== undefined;
  const control = isDrawn
    ? {
        role: 'slider' as const,
        tabIndex: 0,
        'aria-label': `Month in the chart: ${label}`,
        'aria-valuemin': 0,
        'aria-valuemax': periods.length - 1,
        'aria-valuenow': chosen,
        'aria-valuetext': speakMonth(figures, chosen),
        onKeyDown: (event: KeyboardEvent) => {
          const target = monthForKey(event, chosen, periods.length - 1);
          if (target === undefined) return;
          event.preventDefault();
          choose(target);
        },
        ...pointing(plots, setPointed, choose),
      }
    : {};
  const notes = notesFor(figures, frames).join(' ');

  return (
    <div class={isDrawn ? 'chart chart-drawn' : 'chart'} ref={root}>
      {!panels && <Readout figures={figures} index={read} width={size?.width} />}
      <div class={panels ? 'chart-area chart-panels' : 'chart-area'} {...control}>
        {frames.map(({ unit, measures }, index) => (
          <div class="chart-frame" key={measures.map(({ id }) => id).join()}>
            {unit && <p class="chart-unit">{unit}</p>}
            {panels && measures[0] && <PanelHead measure={measures[0]} index={read} />}
            <div
              class={frames.length > 1 ? 'chart-plot chart-plot-small' : 'chart-plot'}
              data-needs-script={isDrawn ? undefined : ''}
            >
              {plots?.[index] ? (
                <DrawnPlot number={index} plot={plots[index]} measures={measures} index={read} />
              ) : (
                index === 0 && <p class="chart-loading">Loading the chart</p>
              )}
            </div>
          </div>
        ))}
      </div>
      <div class="chart-foot">
        <p class="note">
          <span data-needs-script={isDrawn ? undefined : ''}>{notes}</span>
          {compared && periods.includes(compared) && (
            <span class="chart-compared" data-needs-script={isDrawn ? undefined : ''}>
              <svg width="26" height="10" aria-hidden="true">
                <path d="M0 5H26" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4" />
              </svg>
              {formatPeriod(compared)}, compared
            </span>
          )}
        </p>
        <div class="chart-buttons">
          {canStartAtZero && (
            <Button needsScript pressed={isZero} onClick={setZero}>
              Start the axis at zero
            </Button>
          )}
          {children}
        </div>
      </div>
      {!noLegend && (
        <div data-needs-script={isDrawn ? undefined : ''}>
          <LineLegend />
        </div>
      )}
    </div>
  );
}

/** The arrows go one month, Page Up and Page Down a year, Home and End to the ends. */
function monthForKey(event: KeyboardEvent, now: number, last: number): number | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey) return undefined;
  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return now - 1;
    case 'ArrowRight':
    case 'ArrowUp':
      return now + 1;
    case 'PageDown':
      return now - 12;
    case 'PageUp':
      return now + 12;
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return undefined;
  }
}

/**
 * A mouse over the plot, or a finger that moves sideways, shows a month. Letting go chooses it. A
 * finger that moves up or down scrolls the page, and then nothing is chosen.
 */
function pointing(
  plots: readonly Plot[],
  show: (index: number | undefined) => void,
  choose: (index: number) => void,
) {
  const monthAt = (event: PointerEvent): number | undefined => {
    const picture = event.target instanceof Element && event.target.closest('.chart-picture');
    if (!picture) return undefined;
    const plot = plots[Number(picture.getAttribute('data-plot'))] ?? plots[0];
    const { left, width } = picture.getBoundingClientRect();
    return plot?.monthAt(((event.clientX - left) / width) * plot.width);
  };
  return {
    onPointerMove: (event: PointerEvent) => show(monthAt(event)),
    onPointerLeave: () => show(undefined),
    onPointerCancel: () => show(undefined),
    onPointerUp: (event: PointerEvent) => {
      const month = event.isPrimary && event.button === 0 ? monthAt(event) : undefined;
      if (month !== undefined) choose(month);
    },
  };
}

// ---------- The figures of one month ----------

interface ReadoutProps {
  figures: ChartFigures;
  index: number;
  /** After a change of the width it may become lower again. Undefined until the chart is drawn. */
  width: number | undefined;
}

/** Also says which line belongs to which measure. It never becomes lower while a reader moves on. */
function Readout({ figures: { periods, measures }, index, width }: ReadoutProps) {
  const box = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  useLayoutEffect(() => {
    height.current = 0;
  }, [width, measures]);
  useLayoutEffect(() => {
    const { current } = box;
    if (!current || width === undefined) return;
    current.style.minHeight = '';
    height.current = Math.max(height.current, current.offsetHeight);
    current.style.minHeight = `${height.current}px`;
  });
  const status = sharedStatus(measures, index);
  return (
    <div class="chart-readout" ref={box}>
      <p class="chart-month">
        <b>{formatPeriod(periods[index] ?? '')}</b>
        {status && (
          <span>
            <StatusWord status={status} />
          </span>
        )}
      </p>
      {measures.map((measure) => {
        const { id, shortName, line, noLine, months } = measure;
        const month = months[index];
        return (
          <p key={id}>
            <b class={month?.value === null ? 'chart-absent' : undefined}>
              {sayMonth(measure, index)}
            </b>
            {!status && month && month.value !== null && (
              <>
                {' '}
                <StatusWord status={month.status} />
              </>
            )}
            <span>
              {!noLine && <LineKey line={line} />}
              {shortName}
            </span>
          </p>
        );
      })}
    </div>
  );
}

function PanelHead({ measure, index }: { measure: PlottedMeasure; index: number }) {
  const month = measure.months[index];
  return (
    <div class="chart-head">
      <p>
        <LineKey line={measure.line} />
        <b>{measure.shortName}</b>
      </p>
      <p class={month?.value === null ? 'chart-absent' : 'chart-value'}>
        {sayMonth(measure, index)}
      </p>
      {month && (
        <p>
          {formatPeriod(month.period, 'short')} <StatusWord status={month.status} />
        </p>
      )}
    </div>
  );
}

// ---------- The lines ----------

interface DrawnPlotProps {
  number: number;
  plot: Plot;
  measures: readonly PlottedMeasure[];
  index: number;
}

function DrawnPlot({ number, plot, measures, index }: DrawnPlotProps) {
  const { shapes, width, height, top, bottom, x, y } = plot;
  // The same elements again, so that only the mark of the month is drawn anew.
  const picture = useMemo(() => <Picture shapes={shapes} />, [shapes]);
  const at = Math.round(x(index)) + 0.5;
  return (
    <svg
      class="chart-picture"
      data-plot={number}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
    >
      {picture}
      <path d={`M${at} ${top}V${bottom}`} stroke="var(--here)" stroke-width="1.5" />
      {measures.map(({ id, line, months }) => {
        const { value = null, status } = months[index] ?? {};
        return (
          value !== null && (
            <circle
              class={lineClass(line)}
              cx={x(index)}
              cy={y(value)}
              r="4.5"
              fill={status === 'provisional' ? 'var(--paper)' : 'currentColor'}
              stroke="currentColor"
              stroke-width="2.25"
              key={id}
            />
          )
        );
      })}
    </svg>
  );
}

/** Why a chart is empty. A page that knows a better way out shows its own message instead. */
function NothingToDraw({ figures }: { figures: ChartFigures }) {
  const { mode, base, measures } = figures;
  const months = describeRange({ ...figures, mode: 'value' });
  if (mode === 'index' && !base && measures.length > 1)
    return (
      <Empty title="These measures have no month in common">
        <p>An index needs a month in which each of them has a figure. That month is 100.</p>
      </Empty>
    );
  if (mode === 'yoy' || mode === 'mom')
    return (
      <Empty title={`No change to show for ${months}`}>
        <p>
          A change needs two figures: that of the month and that of{' '}
          {mode === 'yoy' ? 'the same month a year earlier' : 'the month before'}.
        </p>
      </Empty>
    );
  return (
    <Empty title={`No figures for ${months}`}>
      <p>{measures.map((measure) => `${measure.name}: ${reasonsFor(measure)}.`).join(' ')}</p>
    </Empty>
  );
}
