import type { ComponentChildren } from 'preact';
import { formatDate, formatLocator, formatNumber } from '../../../shared/format.ts';
import type { Query } from '../../../shared/links.ts';
import type { MapLayer, MapRecord } from '../../../shared/map-records.ts';
import type { RecordDetails } from '../../../shared/record-details.ts';
import { upperFirst } from '../../../shared/words.ts';
import { Citation } from '../../components/citation/citation.tsx';
import { Facts, NotStated, type Fact } from '../../components/facts/facts.tsx';
import { LayerShape } from '../../components/layer-shape/layer-shape.tsx';
import { describeStatus, isApproximate, shapeState } from '../../components/layer-shape/shapes.ts';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { LinkedText, type TextPart } from '../../components/linked-text/linked-text.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { PlacedMap, type PlacedMapProps } from '../../components/map/map.tsx';
import { MissingList, type MissingItem } from '../../components/missing/missing.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { RecordEntry, RecordList } from '../../components/record-entry/record-entry.tsx';
import {
  CapacityValue,
  PositionValue,
  StatusValue,
} from '../../components/record-facts/record-facts.tsx';
import { Section } from '../../components/section/section.tsx';
import { SourceLink, type CitedSource } from '../../components/source/source.tsx';
import { Table } from '../../components/table/table.tsx';
import { kindInText, stateInText, stateTitle } from '../../lib/places.ts';
import type { Step } from './leads.ts';
import type { SectorWords } from './sector.ts';

/** A document that supports the record. */
export interface Document extends CitedSource {
  id: string;
  publisher: string;
  supports: string;
  /** The day of what it reports, or what the document says about its own date. */
  date: string;
}

export type ListedRecord = Pick<MapRecord, 'id' | 'name' | 'geography' | 'status' | 'precision'> & {
  layer: MapLayer;
};

interface State {
  id: string;
  name: string;
}

export interface AssetProps
  extends
    Pick<MapRecord, 'id' | 'name' | 'aliases' | 'geography' | 'status' | 'precision'>,
    Pick<RecordDetails, 'statusAsOf' | 'precisionNote' | 'owners' | 'capacity'> {
  /** For the description of the page. */
  description: string;
  /** The first sentence of the description, and the rest of it, with links to the glossary. */
  what: readonly TextPart[];
  more: readonly TextPart[];
  layer: MapLayer;
  states: readonly State[];
  isOffshore: boolean;
  /** Where the mark stands. Left out for a line. */
  point?: MapRecord['point'];
  positionFrom?: CitedSource;
  /** With the number of facilities that the list has under this name. */
  operator?: { name: string; count: number };
  sector: SectorWords & { name: string };
  documents: readonly Document[];
  lastCheck: string;
  nextCheck: string;
  /** True when the day of the next check has passed. */
  isDue: boolean;
  map: PlacedMapProps;
  missing: readonly MissingItem[];
  /** Records that this one names, such as the field of a terminal. */
  related: readonly ListedRecord[];
  /**
   * The first of the others of its kind in the same states or at sea, and the list with all: those
   * of the same place, or all of the kind when the page has the others of the place already.
   */
  others: {
    records: readonly ListedRecord[];
    /** False when there are others, and all of them are among the related. */
    isOnlyOne: boolean;
    all: { count: number; query: Query; isNear: boolean };
  };
  citation: string;
  steps: readonly Step[];
}

export const AssetPage = (props: AssetProps) => {
  const { id, name, what, more, layer, status, statusAsOf, precision } = props;
  const { documents, lastCheck, nextCheck, isDue, map, missing, steps } = props;
  return (
    <>
      <PageTop
        place={placeOf(props)}
        title={name}
        side={{
          label: 'How this record is checked',
          content: (
            <Facts
              facts={[
                {
                  term: 'Supported by',
                  value: (
                    <JumpLink to="evidence">
                      {documents.length === 1 ? 'One document' : `${documents.length} documents`}
                    </JumpLink>
                  ),
                },
                { term: 'Last check', value: formatDate(lastCheck) },
                {
                  term: 'Next check',
                  value: isDue
                    ? `Was due by ${formatDate(nextCheck)}`
                    : `By ${formatDate(nextCheck)}`,
                },
              ]}
            />
          ),
        }}
      >
        <p class="assets-kind">
          <LayerShape
            shape={layer.shape}
            group={layer.group}
            state={shapeState(status)}
            approximate={isApproximate(precision)}
          >
            {layer.singular}. {describeStatus(status, statusAsOf)}
          </LayerShape>
        </p>
        <p class="lede">
          <LinkedText parts={what} />
        </p>
        {more.length > 0 && (
          <p class="prose">
            <LinkedText parts={more} />
          </p>
        )}
      </PageTop>
      <Section
        id="facts"
        title="What the sources say"
        sideLabel="Its place on the map"
        side={
          <div class="assets-map">
            <PlacedMap {...map} />
            <p class="assets-map-link">
              <SiteLink to={`map/${id}`}>Open on the map</SiteLink>
            </p>
          </div>
        }
      >
        <Facts across facts={factsOf(props)} />
      </Section>
      <Evidence documents={documents} />
      <Section id="missing" title="What this record does not say">
        <MissingList items={missing} />
      </Section>
      <Others {...props} />
      <Section id="cite" title="Cite or correct this record">
        <div class="cols">
          <div>
            <h3 class="assets-block">To cite it</h3>
            <Citation id="assets-citation" text={props.citation} withAddress />
          </div>
          <div>
            <h3 class="assets-block">If you find a mistake</h3>
            <p>
              The document of the publisher is the official record. Where this page differs from it,
              use the document. This site has no public contact address and cannot take reports.
            </p>
            <p class="assets-all">
              <SiteLink to="guide/about-corrections">How mistakes are corrected</SiteLink>
            </p>
          </div>
        </div>
      </Section>
      <Section id="next" title="Where to go from here">
        <NextSteps steps={steps} />
      </Section>
    </>
  );
};

/** A facility in one state stands below that state, and any other one in the list. */
function placeOf({ name, states }: AssetProps) {
  const [state, ...more] = states;
  return {
    above:
      state && !more.length
        ? [{ to: 'states' }, { to: `states/${state.id}`, label: state.name }]
        : [{ to: 'assets' }],
    here: name,
  };
}

// ---------- The facts ----------

function factsOf(props: AssetProps): Fact[] {
  const { status, statusAsOf, owners, capacity, aliases, sector } = props;
  return [
    { term: 'Status', value: <StatusValue status={status} asOf={statusAsOf} /> },
    { term: 'Operator', value: <Operator {...props} /> },
    ...(owners
      ? [{ term: owners.length === 1 ? 'Owner' : 'Owners', value: owners.join(', ') }]
      : []),
    ...(capacity ? [{ term: 'Capacity', value: <CapacityValue capacity={capacity} /> }] : []),
    { term: 'Place', value: <Place {...props} /> },
    { term: 'Position', value: <Position {...props} /> },
    { term: 'Sector', value: <Sector sector={sector} /> },
    ...(aliases.length ? [{ term: 'Also known as', value: aliases.join(', ') }] : []),
  ];
}

/** Below a value. `isLink` is for a line with one link, which then is as high as a finger. */
const More = ({ children, isLink }: { children: ComponentChildren; isLink?: boolean }) => (
  <small class={isLink ? 'assets-more assets-alone' : 'assets-more'}>{children}</small>
);

const Operator = ({ operator }: Pick<AssetProps, 'operator'>) =>
  operator ? (
    <>
      {operator.name}
      {operator.count > 1 && (
        <More isLink>
          <SiteLink to="assets" query={{ q: operator.name }}>
            {operator.count === 2 ? 'Both' : `All ${operator.count}`} facilities under this name
          </SiteLink>
        </More>
      )}
    </>
  ) : (
    <NotStated>Not stated in the sources</NotStated>
  );

function Place({ geography, states, isOffshore }: AssetProps) {
  const links = states.map((state) => (
    <SiteLink to={`states/${state.id}`} key={state.id}>
      {stateTitle(state)}
    </SiteLink>
  ));
  return (
    <>
      {geography}
      <More isLink={states.length === 1}>
        {states.length > 1 ? (
          <>It lies in {joined(links)}, and counts in each of them.</>
        ) : states.length ? (
          <>What else is in {links}</>
        ) : (
          isOffshore && 'A facility at sea lies in no state on this site.'
        )}
      </More>
    </>
  );
}

/** "a, b and c", for links. */
const joined = (items: readonly ComponentChildren[]) =>
  items.map((item, index) => (
    <>
      {index > 0 && (index === items.length - 1 ? ' and ' : ', ')}
      {item}
    </>
  ));

/** How many places behind the point a position is worth: a site, a town, an area. */
const digits = { site: 3, locality: 2, region: 1, corridor: 0 };

function Position({ precision, precisionNote, point, positionFrom }: AssetProps) {
  const place =
    point &&
    `${precision === 'site' ? '' : 'about '}${formatDegrees(point[1], digits[precision], 'N', 'S')}, ${formatDegrees(point[0], digits[precision], 'E', 'W')}`;
  return (
    <>
      <PositionValue precision={precision} note={precisionNote} />
      {(place || positionFrom) && (
        <More>
          {place && `The mark stands at ${place}. `}
          {positionFrom && (
            <>
              Position from <SourceLink {...positionFrom} />.
            </>
          )}
        </More>
      )}
    </>
  );
}

const formatDegrees = (value: number, places: number, above: string, below: string): string =>
  `${formatNumber(Math.abs(value), places)}° ${value < 0 ? below : above}`;

const Sector = ({ sector: { name, meaning, term, regulator } }: Pick<AssetProps, 'sector'>) => (
  <>
    <b>
      <SiteLink to={term}>{name}</SiteLink>.
    </b>{' '}
    {meaning}
    {regulator && (
      <>
        {' '}
        The regulator is <SiteLink to={regulator.to}>{regulator.name}</SiteLink>.
      </>
    )}
  </>
);

// ---------- The evidence ----------

const Evidence = ({ documents }: Pick<AssetProps, 'documents'>) => (
  <Section
    id="evidence"
    title="Evidence"
    side={
      <>
        <p>
          The first document is the main source. Each one supports only what its row says. A date is
          the day of what it reports, or else what the document says about its own date.
        </p>
        <p class="assets-side-more">
          <SiteLink to="guide/methods-map">What a record needs</SiteLink>
        </p>
      </>
    }
  >
    <div class="assets-evidence">
      <Table
        caption="The documents that support this record"
        phones="stack"
        rows={documents.map((document, index) => ({ ...document, index }))}
        rowId={({ index }) => String(index)}
        columns={[
          {
            head: 'Source',
            plain: true,
            cell: ({ name, url, link }) => <SourceLink name={name} url={url} link={link} />,
            below: ({ id, publisher }) => (
              <>
                {publisher}. <SiteLink to={`sources/${id}`}>About this source</SiteLink>
              </>
            ),
          },
          {
            head: 'What it supports',
            cell: ({ supports }) => supports,
            below: ({ locator }) => locator && upperFirst(formatLocator(locator)),
          },
          { head: 'Date', small: true, cell: ({ date }) => date },
        ]}
      />
    </div>
  </Section>
);

// ---------- Other records ----------

const Records = ({ label, records }: { label: string; records: readonly ListedRecord[] }) => (
  <RecordList label={label}>
    {records.map(({ id, name, layer, status, geography, precision }) => (
      <RecordEntry
        key={id}
        name={name}
        to={`assets/${id}`}
        layer={layer}
        status={status}
        detail={geography}
        approximate={isApproximate(precision)}
      />
    ))}
  </RecordList>
);

function Others({ name, layer, states, related, others }: AssetProps) {
  const kinds = kindInText(layer);
  const [state, ...more] = states;
  const where = !state ? 'at sea' : more.length ? 'in these states' : `in ${stateInText(state)}`;
  const { records, isOnlyOne, all } = others;
  return (
    <Section id="others" title="Other records">
      <div class="cols">
        {related.length > 0 && (
          <div>
            <h3 class="assets-block">Connected with this one</h3>
            <Records label={`Connected with ${name}`} records={related} />
          </div>
        )}
        <div>
          <h3 class="assets-block">
            Other {kinds} {where}
          </h3>
          {records.length ? (
            <Records label={`Other ${kinds} ${where}`} records={records} />
          ) : !isOnlyOne ? (
            <p>All those on record are connected with this one, and stand in the list of those.</p>
          ) : (
            <p>
              This is the only {kindInText(layer, 1)} on record {where}. That does not mean that
              there is no other.
            </p>
          )}
          <p class="assets-all">
            <SiteLink to="assets" query={all.query}>
              All {all.count} {kinds} {all.isNear ? where : 'on record'}
            </SiteLink>
          </p>
        </div>
      </div>
    </Section>
  );
}
