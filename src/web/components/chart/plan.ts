// A chart from its figures: how many plots it has, how high they are and where each axis starts.
import type { ChartFigures, PlottedMeasure } from './figures.ts';
import type { TextWidth } from './drawing.ts';
import { axisWidthOf, namesWidthOf, planPlot, shareProvisional, type Plot } from './plot.ts';
import { makeScale, type Scale } from './scale.ts';

export interface Frame {
  /** The unit above a plot, when the chart has several. */
  unit?: string;
  measures: readonly PlottedMeasure[];
  scale: Scale;
  /** The value with a dark line of its own: zero for a change, 100 for an index. */
  reference?: number;
}

interface FrameOptions {
  /** Every axis starts at zero. */
  zero?: boolean;
  /** A small plot for each measure, all with one scale from zero. */
  panels?: boolean;
}

const hasFigure = ({ months }: PlottedMeasure) => months.some(({ value }) => value !== null);
const valuesOf = (measures: readonly PlottedMeasure[]) =>
  measures.flatMap(({ months }) => months.flatMap(({ value }) => value ?? []));

/** The plots of a chart with their scales. A unit without any figure has no plot. */
export function framesOf(
  { mode, plots }: ChartFigures,
  { zero = false, panels = false }: FrameOptions = {},
): Frame[] {
  const isChange = mode === 'yoy' || mode === 'mom';
  const units = plots.flatMap(({ unit, measures }) => {
    const withFigures = measures.filter(hasFigure);
    return withFigures.length ? [{ unit, measures: withFigures }] : [];
  });
  return units.flatMap(({ unit, measures }): Frame[] => {
    const scale = makeScale(valuesOf(measures), {
      steps: panels || units.length > 1 ? 4 : 6,
      finest: mode === 'value' ? 10 ** -Math.max(...measures.map(({ digits }) => digits)) : 0,
      zero: zero || panels || isChange,
      suffix: unit === '%' ? '%' : '',
    });
    const look = {
      scale,
      ...(isChange ? { reference: 0 } : {}),
      ...(mode === 'index' ? { reference: 100 } : {}),
    };
    if (panels) return measures.map((measure) => ({ ...look, measures: [measure] }));
    return [{ ...look, measures, ...(units.length > 1 ? { unit } : {}) }];
  });
}

/** From this width on, the names stand at the ends of the lines. */
export const wideFrom = 640;

/** The height of a plot before the reader's own text size counts. */
export const heightOf = (frames: number, { panels = false, wide = false }): number => {
  if (panels) return 150;
  if (frames > 1) return 214;
  return wide ? 380 : 290;
};

interface Space {
  /** The width of one plot. */
  width: number;
  /** The size of the reader's text: 1 is usual. */
  rem: number;
  textWidth: TextWidth;
  panels?: boolean;
  compared?: string | undefined;
}

export function planFrames(
  frames: readonly Frame[],
  periods: readonly string[],
  { width, rem, textWidth, panels = false, compared }: Space,
): Plot[] {
  const wide = !panels && width >= wideFrom * rem;
  const axisWidth = Math.max(
    0,
    ...frames.map(({ scale }) => axisWidthOf(scale, { rem, textWidth })),
  );
  const names = frames.map(({ measures }) => namesWidthOf({ periods, measures, rem, textWidth }));
  // Larger text needs more room above and below the lines.
  const growth = Math.min(1.5, Math.max(1, (1 + rem) / 2));
  return frames.map(({ measures, scale, reference }) =>
    planPlot({
      ...{ periods, measures, scale, width, rem, textWidth, axisWidth, reference, compared },
      height: Math.round(heightOf(frames.length, { panels, wide }) * growth),
      namesWidth: wide ? Math.max(...names) : undefined,
      bracket: !panels && shareProvisional(measures),
    }),
  );
}
