import { layerColours } from './layer-colours.ts';
import './swatch.css';

/** A dot in the colour of a map layer. */
export const Swatch = ({ layer }: { layer: string }) => (
  <i class="swatch" style={`--swatch:${layerColours[layer]}`} />
);
