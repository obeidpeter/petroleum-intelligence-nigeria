import { lineClass } from '../line-key/lines.ts';
import { hollowWidth, strokes, type Point, type Shape } from './drawing.ts';

const colourOf = (line: number | undefined) => (line ? 'currentColor' : 'var(--ink-2)');
const toPath = (points: readonly Point[]) => `M${points.map((point) => point.join(' ')).join('L')}`;

/** A drawing as elements of an SVG image. The words are said elsewhere, so it is hidden there. */
export const Picture = ({ shapes }: { shapes: readonly Shape[] }) => (
  <>
    {shapes.map((shape, index) => (
      <OneShape shape={shape} key={index} />
    ))}
  </>
);

function OneShape({ shape }: { shape: Shape }) {
  switch (shape.kind) {
    case 'path': {
      const { colour, width, dash } = strokes[shape.stroke];
      const d = toPath(shape.points);
      const line = (
        <path
          class={shape.line ? `chart-line ${lineClass(shape.line)}` : 'chart-line'}
          d={d}
          stroke={colour ? `var(--${colour})` : 'currentColor'}
          stroke-width={width}
          stroke-dasharray={dash}
        />
      );
      if (shape.stroke !== 'double') return line;
      return (
        <>
          {line}
          <path class="chart-line" d={d} stroke="var(--paper)" stroke-width={hollowWidth} />
        </>
      );
    }
    case 'dot':
      return (
        <circle
          class={lineClass(shape.line)}
          cx={shape.at[0]}
          cy={shape.at[1]}
          r={shape.radius}
          fill={shape.open ? 'var(--paper)' : 'currentColor'}
          stroke="currentColor"
          stroke-width={shape.radius > 3 ? 2.25 : 0}
        />
      );
    case 'block': {
      const { at, width, height, open, line } = shape;
      const colour = colourOf(line);
      // The edge of an open one lies inside of it, so that both kinds are of one size.
      const inset = open ? 0.5 : 0;
      return (
        <rect
          class={line ? lineClass(line) : undefined}
          x={at[0] + inset}
          y={at[1] + inset}
          width={Math.max(0, width - 2 * inset)}
          height={height - 2 * inset}
          fill={open ? 'var(--paper)' : colour}
          stroke={open ? colour : undefined}
        />
      );
    }
    case 'text':
      return (
        <text
          class={shape.strong ? 'chart-text chart-text-strong' : 'chart-text'}
          x={shape.at[0]}
          y={shape.at[1]}
          text-anchor={shape.anchor}
        >
          {shape.text}
        </text>
      );
  }
}
