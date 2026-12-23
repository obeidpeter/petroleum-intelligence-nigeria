import type { Gis } from '../../../shared/types.ts';

/** The colour of a layer. The build checks that the layer of every asset exists. */
export const layerColour = (gis: Gis, id: string): string | undefined =>
  gis.layers.find((layer) => layer.id === id)?.colour;
