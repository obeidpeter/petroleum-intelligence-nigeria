import type { ComponentChildren } from 'preact';
import { dotHeights, shapePaths, type LayerGroup, type Shape, type ShapeState } from './shapes.ts';

export interface MarkProps {
  shape: Shape;
  /** Decides the colour. Left out in a legend that is about the form alone. */
  group?: LayerGroup;
  state?: ShapeState;
  /** For a record whose position is an area. */
  approximate?: boolean;
}

/** The mark itself, round the point 0 0, for an <svg> that draws more than one. */
export function LayerMark({ shape, group, state = 'running', approximate }: MarkProps) {
  const path = shapePaths[shape];
  return (
    <g class={group ? `layer-shape-${group}` : undefined}>
      {approximate && <circle class="layer-shape-ring" r="11" stroke-dasharray="3 2.76" />}
      {state === 'running' ? (
        <path d={path} class="layer-shape-full" />
      ) : (
        <path
          d={path}
          class="layer-shape-open"
          transform="scale(.86)"
          stroke-width={state === 'unknown' ? 1.9 : 2.6}
        />
      )}
      {state === 'unknown' && (
        <circle class="layer-shape-full" r="1.9" cy={dotHeights[shape] ?? 0} />
      )}
    </g>
  );
}

interface SheetProps {
  /** Different for each sheet on a page. RepeatedMark names it. */
  id: string;
  marks: readonly MarkProps[];
}

/** The name of one form in a sheet. No two layers have the same shape. */
const formId = (sheet: string, { shape, state = 'running', approximate }: MarkProps) =>
  [sheet, shape, state, ...(approximate ? ['area'] : [])].join('-');

/**
 * Holds each form once, for a long list that repeats them. A list of some hundred facilities would
 * otherwise send the same few shapes again with every name.
 */
export const MarkSheet = ({ id, marks }: SheetProps) => (
  <svg class="layer-shape-sheet" aria-hidden="true">
    <defs>
      {[...new Map(marks.map((mark) => [formId(id, mark), mark]))].map(([form, mark]) => (
        <g id={form} key={form}>
          <LayerMark {...mark} />
        </g>
      ))}
    </defs>
  </svg>
);

/** The same as LayerMark, taken from the sheet with this id. */
export const RepeatedMark = ({ sheet, ...mark }: MarkProps & { sheet: string }) => (
  <use href={`#${formId(sheet, mark)}`} />
);

const Drawing = ({ children, large }: { children: ComponentChildren; large?: boolean }) => (
  <svg
    class={large ? 'layer-shape-drawing layer-shape-large' : 'layer-shape-drawing'}
    viewBox={large ? '-12 -12 24 24' : '-8 -8 16 16'}
    aria-hidden="true"
  >
    {children}
  </svg>
);

/** A mark before the name of a layer or a record. The words have to say what the form means. */
export const LayerShape = ({ children, ...mark }: MarkProps & { children: ComponentChildren }) => (
  <span class="layer-shape">
    <Drawing {...(mark.approximate ? { large: true } : {})}>
      <LayerMark {...mark} />
    </Drawing>
    <span>{children}</span>
  </span>
);

interface LegendProps {
  /** How many records have each form. A form with none is left out. */
  counts: { running: number; stopped: number; unknown: number; approximate: number; lines: number };
}

/** What fill, dot and ring mean, with the number of records of each. */
export function ShapeLegend({ counts }: LegendProps) {
  const entries: [count: number, words: string, drawing: ComponentChildren][] = [
    [counts.running, 'Operating', <LayerMark shape="circle" key="running" />],
    [
      counts.stopped,
      'Not operating, or not yet built',
      <LayerMark shape="circle" state="stopped" key="stopped" />,
    ],
    [
      counts.unknown,
      'Status not stated',
      <LayerMark shape="circle" state="unknown" key="unknown" />,
    ],
    [
      counts.approximate,
      'Shows an area, not a place',
      <g key="approximate">
        <circle class="layer-shape-ring" r="7" stroke-dasharray="2.2 2.2" />
        <circle class="layer-shape-full" r="3" />
      </g>,
    ],
    [
      counts.lines,
      'Pipeline, a line drawn through named places',
      <path class="layer-shape-line layer-shape-pipelines" d="M-8 0H8" key="line" />,
    ],
  ];
  return (
    <ul class="layer-shape-legend" role="list">
      {entries
        .filter(([count]) => count > 0)
        .map(([count, words, drawing]) => (
          <li key={words}>
            <span class="layer-shape">
              <Drawing>{drawing}</Drawing>
              <span>{words}</span>
            </span>
            <span class="layer-shape-count">{count}</span>
          </li>
        ))}
    </ul>
  );
}

export interface LayerCount extends MarkProps {
  id: string;
  /** The name of the layer, as a link to it on the map or as text. */
  name: ComponentChildren;
  count: number;
}

/** The layers with the number of records in each. */
export const LayerCounts = ({ layers }: { layers: readonly LayerCount[] }) => (
  <ul class="layer-shape-counts" role="list">
    {layers.map(({ id, name, count, ...mark }) => (
      <li key={id}>
        <LayerShape {...mark}>{name}</LayerShape>
        <span class="layer-shape-count">{count}</span>
      </li>
    ))}
  </ul>
);
