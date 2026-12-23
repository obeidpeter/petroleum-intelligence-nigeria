import { formatCount } from '../../../shared/format.ts';
import type { Gis } from '../../../shared/types.ts';
import { Icon } from '../../components/icon/icon.tsx';
import { MapLegend } from '../../components/map/map-legend.tsx';
import { NigeriaMap } from '../../components/map/nigeria-map.tsx';
import { useBoundaries } from '../../components/map/use-boundaries.ts';
import './map-preview.css';

/** A picture of the atlas that links to it. */
export function MapPreview({ gis }: { gis: Gis }) {
  const boundaries = useBoundaries();
  return (
    <section class="card pad" aria-labelledby="map-preview-title">
      <div class="card-head">
        <div>
          <h2 id="map-preview-title">Infrastructure atlas</h2>
          <p>
            {`Explore ${gis.assets.length} documented assets across ${formatCount(gis.layers.length, 'layer')}.`}
          </p>
        </div>
      </div>
      <a class="mini-map" href="#atlas" aria-label="Open infrastructure atlas">
        {boundaries === 'loading' ? (
          <div class="pad">Loading map…</div>
        ) : boundaries === 'failed' ? (
          'Open the atlas to browse asset records.'
        ) : (
          <NigeriaMap boundaries={boundaries} gis={gis} assets={gis.assets} />
        )}
      </a>
      <MapLegend layers={gis.layers} />
      <p class="caption">
        Locations are generalised. Select an asset in the atlas to see the source and location
        precision.
      </p>
      <div class="actions">
        <a class="button tonal" href="#atlas">
          <Icon name="map" />
          Open atlas
        </a>
      </div>
    </section>
  );
}
