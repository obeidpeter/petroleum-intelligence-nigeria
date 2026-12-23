import type { Asset, Gis } from '../../../shared/types.ts';
import { NigeriaMap } from '../../components/map/nigeria-map.tsx';
import { useBoundaries } from '../../components/map/use-boundaries.ts';
import { useFocusAfterRender } from '../../lib/focus.ts';
import { changeZoom, zoomLimits, type AtlasView } from './view.ts';
import './atlas-map.css';

interface AtlasMapProps {
  gis: Gis;
  assets: readonly Asset[];
  selected: Asset | undefined;
  view: AtlasView;
  update: (changes: Partial<AtlasView>) => void;
}

/** The map with a button for each asset, and its zoom controls. */
export function AtlasMap({ gis, assets, selected, view, update }: AtlasMapProps) {
  const boundaries = useBoundaries(view);
  const focusAfterRender = useFocusAfterRender();

  if (boundaries === 'loading')
    return (
      <p class="caption" role="status">
        Loading map…
      </p>
    );
  if (boundaries === 'failed')
    return <p class="caption">Boundaries are unavailable. Browse the asset directory.</p>;

  const zoom = (direction: 'in' | 'out') => (event: { currentTarget: HTMLButtonElement }) => {
    const pressed = event.currentTarget;
    // The last step disables the pressed button, so the focus goes to the other one.
    focusAfterRender(() =>
      pressed.disabled ? pressed.parentElement?.querySelector('button:enabled') : pressed,
    );
    update({ zoom: changeZoom(view.zoom, direction) });
  };
  return (
    <div class="map-panel">
      <NigeriaMap
        boundaries={boundaries}
        gis={gis}
        assets={assets}
        selected={selected}
        zoom={view.zoom}
        onSelect={(asset) => update({ asset: asset.id })}
      />
      <div class="zoom">
        <button
          type="button"
          aria-label="Zoom in"
          class="icon-button"
          disabled={view.zoom >= zoomLimits.max}
          onClick={zoom('in')}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          class="icon-button"
          disabled={view.zoom <= zoomLimits.min}
          onClick={zoom('out')}
        >
          −
        </button>
      </div>
    </div>
  );
}
