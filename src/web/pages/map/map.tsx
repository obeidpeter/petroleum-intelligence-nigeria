import { SiteLink } from '../../components/link/site-link.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { Section } from '../../components/section/section.tsx';
import type { QueryNotice } from '../../lib/query.ts';
import { Island } from '../../components/island/island.tsx';
import type { AtlasProps } from './atlas.island.tsx';
import { TablePage, type TableProps } from './table.tsx';

export type MapProps =
  | { view: 'map'; notices: readonly QueryNotice[]; atlas: AtlasProps }
  | { view: 'list'; table: TableProps };

export const MapPage = (props: MapProps) => (
  <>
    {props.view === 'list' ? (
      <TablePage {...props.table} />
    ) : (
      <>
        <div class="map-notice">
          <AddressNotice notices={props.notices} />
        </div>
        <Island of="map/atlas" when="now" props={props.atlas} />
      </>
    )}
    <div class="page map-below">
      <About {...(props.view === 'map' ? { credit: props.atlas.still.credit } : {})} />
    </div>
  </>
);

/** What a reader has to know before relying on a mark, and where to go from here. */
const About = ({ credit }: { credit?: string }) => (
  <Section id="about-the-map" title="How to read the map">
    <div class="map-about">
      <div class="flow">
        <p>
          The map is a selection from public sources, and no register of every facility. A facility
          is on it when a published document supports its name and its place. If one is missing,
          that says nothing about whether it exists.
        </p>
        <p>
          Most marks show a town or an area, and not the site itself. A pipeline is a line drawn
          through the places that its sources name, so the pipe can run elsewhere. No position is
          good enough for navigation, digging or a search of land.
        </p>
        {credit && <p>{credit}</p>}
        <p class="map-link">
          <SiteLink to="guide/methods-map">How the records are chosen and checked</SiteLink>
        </p>
      </div>
      <div class="no-print">
        <NextSteps
          steps={[
            {
              to: 'states',
              label: 'See one state',
              note: 'Its facilities by kind, on a map of its own',
            },
            {
              to: 'assets',
              label: 'Read the facilities as a table',
              note: 'With place, operator and status, to filter or print',
            },
            {
              to: 'explore',
              label: 'Look at the national figures',
              note: 'Oil, gas and fuel, month by month',
            },
            {
              to: 'business',
              label: 'Plan a business beside these facilities',
              note: 'Permits, fees and steps for each route',
            },
          ]}
        />
      </div>
    </div>
  </Section>
);
