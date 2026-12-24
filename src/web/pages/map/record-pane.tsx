import type { RefObject } from 'preact';
import type { MapLayer } from '../../../shared/map-records.ts';
import type { Query } from '../../../shared/links.ts';
import { Button, ButtonRow, LinkButton, TextButton } from '../../components/button/button.tsx';
import type { Fact } from '../../components/facts/facts.tsx';
import { LayerShape } from '../../components/layer-shape/layer-shape.tsx';
import {
  isApproximate,
  shapeState,
  statusNames,
  type AssetStatus,
} from '../../components/layer-shape/shapes.ts';
import { SiteLink } from '../../components/link/site-link.tsx';
import type { MapFilter } from '../../components/map/filter.ts';
import { Failed, Waiting } from '../../components/message/message.tsx';
import { RecordFacts } from '../../components/record-facts/record-facts.tsx';
import type { LoadedDetails } from './details.ts';
import type { Chosen, Listing } from './listing.ts';
import { countWords } from './words.ts';

interface Named {
  id: string;
  name: string;
}

/** Links that this page follows itself when its script runs. */
interface Follow {
  onRecord: ((id: string) => void) | undefined;
  onState: ((id: string) => void) | undefined;
}

interface RecordProps extends Follow {
  chosen: Chosen;
  layer: MapLayer;
  states: readonly Named[];
  loaded: LoadedDetails;
  /** The filters, for the links of a page without scripts. */
  filters: Query;
  /** False when the filters leave it out of the list and off the map. */
  isShown: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
  onZoom: () => void;
  onBack: () => void;
}

/** The facility that is chosen. */
export function RecordPane({
  chosen: { record, together },
  layer: { shape, group, singular },
  states,
  loaded,
  filters,
  isShown,
  heading,
  onZoom,
  onBack,
  onRecord,
  onState,
}: RecordProps) {
  const { id, name, aliases, status, precision, geography, offshore } = record;
  const details = loaded.state === 'ready' ? loaded.details : undefined;
  const own = states.filter((state) => record.states.includes(state.id));
  const more: Fact[] = [
    {
      term: own.length > 1 ? 'States' : 'State',
      value: own.length ? (
        <Links
          items={own}
          to={(state) => ({ to: 'map', query: { ...filters, state } })}
          onFollow={onState}
        />
      ) : offshore ? (
        'None, it is offshore'
      ) : (
        'Not stated'
      ),
    },
    ...(together.length
      ? [
          {
            term: 'At the same point',
            value: (
              <Links
                items={together}
                to={(other) => ({ to: `map/${other}`, query: filters })}
                onFollow={onRecord}
              />
            ),
          },
        ]
      : []),
    ...(aliases.length
      ? [{ term: aliases.length > 1 ? 'Other names' : 'Other name', value: aliases.join(', ') }]
      : []),
  ];
  return (
    <>
      <div class="map-record-top">
        <p class="note quiet">
          <LayerShape
            shape={shape}
            group={group}
            state={shapeState(status)}
            approximate={isApproximate(precision)}
          >
            {singular}
          </LayerShape>
        </p>
        <span class="map-back">
          <TextButton needsScript onClick={onBack}>
            Back to the list
          </TextButton>
        </span>
      </div>
      <h2 id="map-record-title" tabindex={-1} ref={heading}>
        {name}
      </h2>
      <p class="note">{geography}</p>
      {!isShown && (
        <p data-without-script>
          The filters leave it out of the list and off the map.{' '}
          <SiteLink to={`map/${id}`}>Clear the filters</SiteLink>
        </p>
      )}
      {details && <p>{details.description}</p>}
      <ButtonRow>
        <Button needsScript onClick={onZoom}>
          Zoom to it
        </Button>
        <LinkButton to={`assets/${id}`}>Open the page</LinkButton>
      </ButtonRow>
      <RecordFacts record={record} details={details} more={more} />
      {loaded.state === 'waiting' && (
        <Waiting height="line">Loading the rest of this record</Waiting>
      )}
      {loaded.state === 'failed' && (
        <Failed
          title="The rest of this record did not load."
          retry={<Button onClick={loaded.retry}>Try again</Button>}
        >
          Its page has all of it.
        </Failed>
      )}
    </>
  );
}

const Links = ({
  items,
  to,
  onFollow,
}: {
  items: readonly Named[];
  to: (id: string) => { to: string; query: Query };
  onFollow: ((id: string) => void) | undefined;
}) => (
  <ul class="map-links" role="list">
    {items.map(({ id, name }) => (
      <li key={id}>
        <SiteLink {...to(id)} onFollow={onFollow && (() => onFollow(id))}>
          {name}
        </SiteLink>
      </li>
    ))}
  </ul>
);

const withoutStatus = (filters: Query): Query => ({ ...filters, status: undefined });

interface SummaryProps {
  listing: Listing;
  state: Named | undefined;
  /** True when a layer, a status or a word limits the list as well. */
  isNarrowed: boolean;
  /** The status that is chosen. */
  status: MapFilter['status'];
  /** The filters, for the links of a page without scripts. */
  filters: Query;
  /** Left out while the page cannot follow a link itself. */
  onStatus: ((status: AssetStatus | '') => void) | undefined;
  heading: RefObject<HTMLHeadingElement | null>;
}

/** What stands there while no facility is chosen: the state that is, and what the sources report. */
export const SummaryPane = ({
  listing,
  state,
  isNarrowed,
  status: chosen,
  filters,
  onStatus,
  heading,
}: SummaryProps) => (
  <>
    <h2 id="map-record-title" tabindex={-1} ref={heading}>
      {state ? state.name : 'No facility chosen'}
    </h2>
    {state ? (
      <>
        <p class="quiet">
          {countWords(listing.found)} {isNarrowed ? 'here fit the filters' : 'on record'}. A state
          with few records may still have facilities that no public source describes.
        </p>
        <p class="map-link">
          <SiteLink to={`states/${state.id}`}>Open the page for {state.name}</SiteLink>
        </p>
      </>
    ) : (
      <>
        <p class="quiet no-print" data-needs-script>
          Choose a mark, or a name in the list. A press on a state shows only that state.
        </p>
        <p class="quiet no-print" data-without-script>
          Choose a name in the list.
        </p>
        <p class="quiet">
          These are facilities that public sources name, not a full list. One that is not here may
          still exist.
        </p>
      </>
    )}
    {listing.statuses.length > 0 && (
      <div class="map-tally">
        <h3>What the sources report</h3>
        <ul role="list">
          {listing.statuses.map(([status, count]) => (
            <li key={status}>
              <SiteLink
                to="map"
                query={{ ...filters, status }}
                aria-current={status === chosen ? 'true' : undefined}
                onFollow={onStatus && (() => onStatus(status))}
              >
                {statusNames[status]}
              </SiteLink>
              <span>{count}</span>
            </li>
          ))}
        </ul>
        {chosen && (
          <p class="map-link">
            <SiteLink
              to="map"
              query={withoutStatus(filters)}
              onFollow={onStatus && (() => onStatus(''))}
            >
              Show every status
            </SiteLink>
          </p>
        )}
      </div>
    )}
  </>
);
