// The map as two still pictures, with the number of records of each kind.
import {
  isApproximate,
  shapeState,
  type LayerGroup,
  type Shape,
} from '../../components/layer-shape/shapes.ts';
import { stillMap } from '../../components/map/maps.ts';
import type { Still } from '../../components/map/still.ts';
import type { Site } from '../../lib/site.ts';

export interface Facilities {
  total: number;
  country: Still;
  delta: Still;
  /** The states that neither picture has room to name. */
  unnamed: string[];
  /** In the order of the map. A layer without a record is left out. */
  layers: { id: string; label: string; count: number; shape: Shape; group: LayerGroup }[];
  /** How many records have each form of a mark. */
  forms: { running: number; stopped: number; unknown: number; approximate: number; lines: number };
}

/**
 * One arrangement of the marks for every screen: as wide as a phone, so that none of them touch. A
 * second one for wide screens would take a sixth of what a first visit may load.
 */
const widths = { small: 360 };

export function facilitiesOf(site: Site): Facilities {
  const { assets, layers } = site;
  const countOf = (fits: (asset: (typeof assets)[number]) => boolean) => assets.filter(fits).length;
  const withState = (state: ReturnType<typeof shapeState>) =>
    countOf(({ status }) => shapeState(status) === state);
  const country = stillMap(site, {
    label: 'Map of Nigeria with the facilities on record',
    show: 'nigeria',
    frame: 'delta',
    widths,
  });
  const delta = stillMap(site, {
    label: 'Map of the Niger Delta with the facilities on record',
    show: 'delta',
    widths,
  });
  const named = new Set(delta.small.names.map(({ lines }) => lines.join(' ')));
  return {
    ...{ total: assets.length, country, delta },
    unnamed: country.small.missing.filter((name) => !named.has(name)),
    layers: layers.flatMap(({ id, label, shape, group }) => {
      const count = countOf(({ layer }) => layer === id);
      return count ? [{ id, label, count, shape, group }] : [];
    }),
    forms: {
      running: withState('running'),
      stopped: withState('stopped'),
      unknown: withState('unknown'),
      approximate: countOf(({ precision }) => isApproximate(precision)),
      lines: countOf(({ route }) => Boolean(route)),
    },
  };
}
