import type { ComponentChildren } from 'preact';
import { Island } from '../island/island.tsx';
import type { PlacedMapProps } from './live.island.tsx';
import { StillNotes } from './notes.tsx';
import { Picture } from './picture.tsx';
import type { Still } from './still.ts';

export type { PlacedMapProps };

interface StillProps {
  /** The start of the ids inside. Different for each map on a page. */
  id: string;
  still: Still;
}

/** A map to look at. It is part of the page and needs no script. */
export const MapStill = ({ id, still }: StillProps) => (
  <div class="map-view">
    <Picture id={id} still={still} />
    <StillNotes still={still} />
  </div>
);

/** Two pictures side by side, or one below the other on a phone. */
export const MapPair = ({ children }: { children: ComponentChildren }) => (
  <div class="map-view-pair">{children}</div>
);

/**
 * A map of one state or one record that a reader can move: <PlacedMap {...stateMap(site, 'rivers')}>.
 * It stands anywhere in a page. Without a script it is a picture.
 */
export const PlacedMap = (props: PlacedMapProps) => (
  <Island of="map/live" props={props} when="visible" />
);
