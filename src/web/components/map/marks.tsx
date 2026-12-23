import { LayerMark } from '../layer-shape/layer-shape.tsx';
import { shapePaths } from '../layer-shape/shapes.ts';
import type { MarkForm, RingParts } from './still.ts';

/** The mark of one facility round the point 0 0. A pale edge parts it from what is below. */
export const Mark = ({ shape, group, state, approximate }: Omit<MarkForm, 'id'>) => (
  <>
    <path class="map-view-halo" d={shapePaths[shape]} />
    <LayerMark shape={shape} group={group} state={state} approximate={approximate} />
  </>
);

/** Several marks as one: their number, and round it a part of the ring for each group. */
export function Ring({ radius, parts }: { radius: number; parts: RingParts }) {
  const count = parts.reduce((sum, [, part]) => sum + part, 0);
  const line = radius - 2;
  let turn = 0;
  return (
    <>
      <circle class="map-view-plate" r={radius} />
      {parts.length === 1
        ? parts.map(([group]) => (
            <circle class={`map-view-ring layer-shape-${group}`} r={line} key={group} />
          ))
        : parts.map(([group, part]) => {
            const from = turn / count;
            turn += part;
            return (
              <path
                class={`map-view-ring layer-shape-${group}`}
                d={arc(line, from, turn / count)}
                key={group}
              />
            );
          })}
      <text class="map-view-count" y="0.35em">
        {count}
      </text>
    </>
  );
}

/** A part of a circle, from the top and clockwise, with a small gap at both ends. */
function arc(radius: number, from: number, to: number): string {
  const gap = 0.09;
  const [start, end] = [from * 2 * Math.PI + gap, to * 2 * Math.PI - gap];
  const at = (angle: number) =>
    [Math.sin(angle), -Math.cos(angle)].map((value) => (value * radius).toFixed(2)).join(' ');
  return `M${at(start)}A${radius} ${radius} 0 ${end - start > Math.PI ? 1 : 0} 1 ${at(end)}`;
}
