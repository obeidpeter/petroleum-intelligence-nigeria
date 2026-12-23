import type { Layer } from '../../../shared/types.ts';
import { Swatch } from './swatch.tsx';
import './map-legend.css';

export const MapLegend = ({ layers }: { layers: readonly Layer[] }) => (
  <div class="legend" aria-label="Map legend">
    {layers.map((layer) => (
      <span key={layer.id}>
        <Swatch colour={layer.colour} />
        {layer.label}
      </span>
    ))}
  </div>
);
