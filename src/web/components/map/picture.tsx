import type { ComponentChildren } from 'preact';
import { Mark, Ring } from './marks.tsx';
import type { Arrangement, Still } from './still.ts';

interface Props {
  /** The names of the forms start with it, so it is different for each map on a page. */
  id: string;
  still: Still;
}

const at = (value: number) => `${value}%`;

/** A map as the worker writes it. It needs no script, and it keeps its shape in any width. */
export function Picture({ id, still }: Props) {
  const { label, ratio, ground, forms, small, wide, phone, edge } = still;
  const arranged = (on: Arrangement) => <Arranged id={id} forms={forms} on={on} />;
  if (phone && wide)
    return (
      <>
        <Sheet label={label} ratio={ratio} screen="map-view-wide">
          <Forms id={id} forms={forms} />
          <Window box={ground.box}>
            <GroundPaths id={`${id}-ground`} still={still} />
          </Window>
          {arranged(wide)}
        </Sheet>
        <Sheet label={label} ratio={phone.ratio} screen="map-view-small">
          <Window box={phone.box}>
            <use href={`#${id}-ground`} />
          </Window>
          {arranged(small)}
        </Sheet>
      </>
    );
  return (
    <Sheet label={label} ratio={ratio}>
      <Forms id={id} forms={forms} />
      <Window box={ground.box}>
        <GroundPaths still={still} />
      </Window>
      {still.frame && <Frame of={still.frame} />}
      {edge && <Edge {...edge} />}
      {wide ? (
        <>
          <g class="map-view-small">{arranged(small)}</g>
          <g class="map-view-wide">{arranged(wide)}</g>
        </>
      ) : (
        arranged(small)
      )}
    </Sheet>
  );
}

interface SheetProps {
  label: string;
  ratio: number;
  /** The class for the width of the screen on which it is shown. */
  screen?: 'map-view-small' | 'map-view-wide';
  children: ComponentChildren;
}

/** Without a viewBox the marks and the names keep their size. The numbers only give the shape. */
const Sheet = ({ label, ratio, screen, children }: SheetProps) => (
  <svg
    class={screen ? `map-view-picture ${screen}` : 'map-view-picture'}
    width={Math.round(ratio * 4000)}
    height="4000"
    role="img"
    aria-label={label}
  >
    {children}
  </svg>
);

const Forms = ({ id, forms }: { id: string; forms: Still['forms'] }) => (
  <defs>
    {forms.map(({ id: form, ...mark }) => (
      <g id={`${id}-${form}`} key={form}>
        <Mark {...mark} />
      </g>
    ))}
  </defs>
);

const Window = ({ box, children }: { box: readonly number[]; children: ComponentChildren }) => (
  <svg viewBox={box.join(' ')} preserveAspectRatio="none" overflow="visible">
    {children}
  </svg>
);

const GroundPaths = ({ id, still: { ground, routes } }: { id?: string; still: Still }) => (
  <g id={id}>
    {ground.sea.map(({ km, path }) => (
      <path class={`map-view-sea-${km}`} d={path} key={km} />
    ))}
    <path class="map-view-beyond" d={ground.beyond} />
    <path class="map-view-border" d={ground.borders} />
    <path class="map-view-state" d={ground.country} />
    <path class="map-view-border" d={ground.states} />
    {ground.chosen && <path class="map-view-here" d={ground.chosen} />}
    {routes && <path class="map-view-route" d={routes} />}
  </g>
);

const Frame = ({ of: [x, y, width, height] }: { of: Still['frame'] & object }) => (
  <rect class="map-view-frame" x={at(x)} y={at(y)} width={at(width)} height={at(height)} />
);

/** Marks and names, with the scale and the degrees. */
function Arranged({ id, forms, on }: { id: string; forms: Still['forms']; on: Arrangement }) {
  const form = (index: number) => `#${id}-${forms[index]?.id}`;
  return (
    <>
      {on.names.map(({ kind, at: [nameX, nameY], lines }) => (
        <text class={`map-view-name-${kind}`} x={at(nameX)} y={at(nameY)} key={lines[0]}>
          {lines.length === 1
            ? lines[0]
            : lines.map((line, index) => (
                <tspan x={at(nameX)} dy={index ? '1.17em' : undefined} key={line}>
                  {line}
                </tspan>
              ))}
        </text>
      ))}
      {on.marks.map(([index, x, y]) => (
        <use href={form(index)} x={at(x)} y={at(y)} key={`${x} ${y}`} />
      ))}
      {on.rings.map(({ at: [x, y], radius, parts }) => (
        <svg x={at(x)} y={at(y)} overflow="visible" key={`${x} ${y}`}>
          <Ring radius={radius} parts={parts} />
        </svg>
      ))}
      {on.chosen && (
        <svg x={at(on.chosen[1])} y={at(on.chosen[2])} overflow="visible">
          <circle class="map-view-chosen" r="13" />
          <use href={form(on.chosen[0])} />
        </svg>
      )}
      {on.degrees.map(({ side, at: place, text }) =>
        side === 'top' ? (
          <text class="map-view-degree" x={at(place)} y="19" key={text}>
            {text}
          </text>
        ) : (
          <text class="map-view-degree map-view-from" x="11" y={at(place)} key={text}>
            {text}
          </text>
        ),
      )}
      {on.bar && <Bar {...on.bar} />}
    </>
  );
}

/** Kilometres. Its length is a part of the width, so it is true at every size of the picture. */
const Bar = ({ km, length, corner: [right, bottom] }: Arrangement['bar'] & object) => (
  <svg x={at(right * 100)} y={at(bottom * 100)} overflow="visible">
    <svg x={right ? at(-length) : 0} overflow="visible">
      <g transform={`translate(${right ? -18 : 18} ${bottom ? -34 : 8})`}>
        <text class="map-view-degree map-view-from" y="11">
          {km} km
        </text>
        <rect class="map-view-block" y="16" width={at(length / 2)} height="5" />
        <rect class="map-view-bar" y="16" width={at(length)} height="5" />
      </g>
    </svg>
  </svg>
);

/** The blocks along the first two sides, and once more along the others. */
const Edge = ({ across, down }: Still['edge'] & object) => {
  const flat = (
    <>
      <rect class="map-view-edge" width="100%" height="6" />
      <svg viewBox="0 0 1000 1" preserveAspectRatio="none" height="6">
        <path class="map-view-block" d={across} />
      </svg>
    </>
  );
  const upright = (
    <>
      <rect class="map-view-edge" width="6" height="100%" />
      <svg viewBox="0 0 1 1000" preserveAspectRatio="none" width="6">
        <path class="map-view-block" d={down} />
      </svg>
    </>
  );
  return (
    <>
      {flat}
      <svg y="100%" overflow="visible">
        <g transform="translate(0 -6)">{flat}</g>
      </svg>
      {upright}
      <svg x="100%" overflow="visible">
        <g transform="translate(-6)">{upright}</g>
      </svg>
      <rect class="map-view-line" width="100%" height="100%" />
    </>
  );
};
