import { useMemo } from 'preact/hooks';
import type { Asset, Boundaries, Gis } from '../../../shared/types.ts';
import { useFocusAfterRender } from '../../lib/focus.ts';
import { layerColour } from './layers.ts';
import { areaPath, linePath, mapSize, project, viewBox } from './projection.ts';
import './nigeria-map.css';

interface NigeriaMapProps {
  boundaries: Boundaries;
  gis: Gis;
  /** The assets to show. */
  assets: readonly Asset[];
  selected?: Asset | undefined;
  zoom?: number;
  /** Makes every asset a button. Without it the map is a picture. */
  onSelect?: ((asset: Asset) => void) | undefined;
}

export function NigeriaMap(props: NigeriaMapProps) {
  const { boundaries, gis, assets, selected, zoom = 1, onSelect } = props;
  // The selected pin is drawn last, on top of the others.
  const pins = assets.filter((asset) => asset !== selected);
  if (selected) pins.push(selected);
  return (
    <svg
      class="map-svg"
      viewBox={viewBox(zoom, selected?.point)}
      role={onSelect ? 'group' : 'img'}
      aria-label="Nigeria map with 36 states, FCT and selected public petroleum assets"
    >
      <Grid />
      <States boundaries={boundaries} gis={gis} selected={selected} named={Boolean(onSelect)} />
      <text x="348" y="130" class="country-label">
        NIGERIA
      </text>
      <text x="113" y="467" class="water-label">
        Gulf of Guinea
      </text>
      {assets.map(
        (asset) => asset.route && <path key={asset.id} class="route" d={linePath(asset.route)} />,
      )}
      <Pins gis={gis} assets={pins} selected={selected} zoom={zoom} onSelect={onSelect} />
    </svg>
  );
}

const { width, height } = mapSize;
const meridians = [3, 5, 7, 9, 11, 13].map((longitude) => project([longitude, 0])[0]);
const parallels = [4, 6, 8, 10, 12, 14].map((latitude) => project([0, latitude])[1]);

const Grid = () => (
  <>
    {meridians.map((x) => (
      <line key={x} class="grid" x1={x} x2={x} y1="0" y2={height} />
    ))}
    {parallels.map((y) => (
      <line key={y} class="grid" x1="0" x2={width} y1={y} y2={y} />
    ))}
  </>
);

interface StatesProps {
  boundaries: Boundaries;
  gis: Gis;
  selected: Asset | undefined;
  /** Shows the name of a state under the pointer. */
  named: boolean;
}

function States({ boundaries, gis, selected, named }: StatesProps) {
  const states = useMemo(() => {
    const withAssets = new Set(gis.assets.flatMap((asset) => asset.states));
    return boundaries.features.map(({ geometry, properties: { name } }) => ({
      name,
      class: withAssets.has(name) ? 'state oil-state' : 'state',
      path: areaPath(
        geometry.type === 'MultiPolygon' ? geometry.coordinates.flat() : geometry.coordinates,
      ),
    }));
  }, [boundaries, gis]);
  return (
    <>
      {states.map((state) => (
        <path
          key={state.name}
          class={state.class + (selected?.states.includes(state.name) ? ' highlight' : '')}
          fill-rule="evenodd"
          d={state.path}
        >
          {named && <title>{state.name}</title>}
        </path>
      ))}
    </>
  );
}

interface PinsProps extends Pick<NigeriaMapProps, 'gis' | 'assets' | 'selected' | 'onSelect'> {
  zoom: number;
}

function Pins({ gis, assets, selected, zoom, onSelect }: PinsProps) {
  const focusAfterRender = useFocusAfterRender();
  return (
    <>
      {assets.map((asset) => {
        const [x, y] = project(asset.point);
        const active = asset === selected;
        const choose = (event: { currentTarget: SVGGElement }) => {
          const pin = event.currentTarget;
          focusAfterRender(() => pin);
          onSelect?.(asset);
        };
        const button = onSelect && {
          role: 'button' as const,
          tabindex: 0,
          'aria-label': `${asset.name} · ${asset.precision}`,
          'aria-pressed': active,
          onClick: choose,
          onKeyDown: (event: KeyboardEvent & { currentTarget: SVGGElement }) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            choose(event);
          },
        };
        return (
          <g key={asset.id} class="pin-group" {...button}>
            <circle cx={x} cy={y} r={(button ? 12 : 10) / zoom} fill="transparent" />
            <circle
              class={active ? 'pin pin-selected' : 'pin'}
              cx={x}
              cy={y}
              r={(active ? 7.8 : 6.2) / zoom}
              fill={layerColour(gis, asset.layer)}
            />
            {button && <title>{asset.name}</title>}
          </g>
        );
      })}
    </>
  );
}
