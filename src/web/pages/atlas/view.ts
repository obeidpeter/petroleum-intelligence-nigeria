import type { Asset } from '../../../shared/types.ts';
import { isLayer, layerColours } from '../../components/map/layer-colours.ts';
import type { Memory } from '../../lib/memory.ts';

export const allSectors = 'All sectors';

/** What the visitor chose in the atlas. */
export interface AtlasView {
  layers: ReadonlySet<string>;
  query: string;
  sector: string;
  /** The id of the selected asset, or an empty string. Kept while a filter hides the asset. */
  asset: string;
  zoom: number;
  listOnly: boolean;
}

const allLayers: ReadonlySet<string> = new Set(Object.keys(layerColours));
const unfiltered = { layers: allLayers, query: '', sector: allSectors, asset: '' };

export const atlasView: Memory<AtlasView> = {
  current: { ...unfiltered, zoom: 1, listOnly: false },
};

/**
 * The view an address asks for: an asset, a layer, "gas" for the two gas layers, or "all". Without
 * a detail the visitor finds the atlas as they left it.
 */
export function openView(
  view: AtlasView,
  detail: string | undefined,
  assets: readonly Asset[],
): AtlasView {
  if (!detail) return view;
  const asset = assets.find((item) => item.id === detail);
  if (asset) {
    const layers = new Set(view.layers).add(asset.layer);
    return { ...view, ...unfiltered, layers, asset: asset.id };
  }
  if (detail === 'all') return { ...view, ...unfiltered, zoom: 1 };
  const layers = (detail === 'gas' ? ['processing', 'pipeline'] : [detail]).filter(isLayer);
  return { ...view, ...unfiltered, layers: layers.length ? new Set(layers) : allLayers };
}

/** The assets that pass the layer, sector and text filters. */
export function matchingAssets(assets: readonly Asset[], view: AtlasView): Asset[] {
  const query = view.query.toLowerCase().trim();
  return assets.filter(
    (asset) =>
      view.layers.has(asset.layer) &&
      (view.sector === allSectors || view.sector === asset.sector) &&
      [asset.name, asset.geography, asset.sector, ...asset.states]
        .join(' ')
        .toLowerCase()
        .includes(query),
  );
}

export const zoomLimits = { min: 1, max: 2.4 };

export function changeZoom(zoom: number, direction: 'in' | 'out'): number {
  const next = Math.round((zoom + (direction === 'in' ? 0.35 : -0.35)) * 100) / 100;
  return Math.max(zoomLimits.min, Math.min(zoomLimits.max, next));
}
