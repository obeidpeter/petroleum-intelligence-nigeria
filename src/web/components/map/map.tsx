import type { ComponentChildren } from 'preact';
import type { Query } from '../../../shared/links.ts';
import { Island } from '../island/island.tsx';
import { SiteLink } from '../link/site-link.tsx';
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

interface LinkProps extends StillProps {
  /** The large map with the same place. */
  to: string;
  query?: Query;
  /** The words of the link, below the picture. */
  children: ComponentChildren;
}

/** A small picture for the margin of a page, which leads to the large map. */
export const MapLink = ({ id, still, children, ...target }: LinkProps) => (
  <>
    <SiteLink class="map-view-link" {...target}>
      <span class="map-view">
        <Picture id={id} still={still} />
      </span>
      <span class="map-view-link-words">{children}</span>
    </SiteLink>
    {still.precision && <p>{still.precision}</p>}
  </>
);

/** Two pictures side by side, or one below the other on a phone. */
export const MapPair = ({ children }: { children: ComponentChildren }) => (
  <div class="map-view-pair">{children}</div>
);

/**
 * A map of one state that a reader can move: <PlacedMap {...stateMap(site, 'rivers')}>. It stands anywhere in a page. Without a script it is a picture.
 */
export const PlacedMap = (props: PlacedMapProps) => (
  <Island of="map/live" props={props} when="visible" />
);
