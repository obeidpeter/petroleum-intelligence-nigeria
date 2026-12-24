import { Fragment } from 'preact';
import { formatList } from '../../../shared/format.ts';
import type { MapLayer, MapRecord } from '../../../shared/map-records.ts';
import { LinkButton } from '../../components/button/button.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { LayerCounts, LayerShape, ShapeLegend } from '../../components/layer-shape/layer-shape.tsx';
import {
  describeStatus,
  isApproximate,
  shapeState,
  statusNames,
  type AssetStatus,
} from '../../components/layer-shape/shapes.ts';
import { LinkList, NextSteps } from '../../components/link-list/link-list.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { MapLink, PlacedMap, type PlacedMapProps } from '../../components/map/map.tsx';
import type { Still } from '../../components/map/still.ts';
import { MissingList, type MissingItem } from '../../components/missing/missing.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { Table } from '../../components/table/table.tsx';
import { kindInText } from '../../lib/places.ts';
import { facilities } from './summary.ts';

type Basics = Pick<MapRecord, 'id' | 'name' | 'status' | 'precision' | 'operator'>;

export interface KindGroup {
  layer: MapLayer;
  /** How many there are. The page has the first of them. */
  count: number;
  records: readonly (Basics & {
    statusAsOf?: string;
    /** The first sentence of its description. */
    what: string;
    /** The other states in which it lies. */
    also: readonly string[];
  })[];
}

export type FacilityRow = KindGroup['records'][number];
export type SeaRow = FacilityRow & { layer: MapLayer };

export interface StateProps {
  id: string;
  /** "Rivers State", and "the Federal Capital Territory" inside a sentence. */
  title: string;
  inText: string;
  capital: string;
  zone: { id: string; label: string };
  count: number;
  running: number;
  /** "6 oil and gas fields", "6 gas power stations", "14 others": each with its place on the page. */
  parts: readonly { text: string; place: string }[];
  /** The facility of a state that has one, with its kind and status: "fuel or LPG depot, planned". */
  only?: { id: string; name: string; form: string };
  kinds: readonly KindGroup[];
  /** How many of the facilities lie in other states too. */
  shared: number;
  /** The map with the facilities. A state without one has a small picture of its place. */
  map?: PlacedMapProps;
  outline?: Still;
  /** How many have each form on the map. */
  forms: Parameters<typeof ShapeLegend>[0]['counts'];
  /** For a state on the coast: the facilities at sea that go with it. */
  sea?: { records: readonly SeaRow[]; count: number };
  /** How many have each status, in the order from running to planned. */
  statuses: readonly (readonly [status: AssetStatus, count: number])[];
  gaps: readonly MissingItem[];
  /** Business routes that go with what is here, and why each does. */
  routes: readonly { id: string; name: string; fits: string }[];
  neighbours: readonly { id: string; title: string; counts: string }[];
  /** What it means that something is not on record. */
  noRecordMeans: string;
}

export const StatePage = (props: StateProps) => (
  <>
    <Top {...props} />
    {props.map && <MapOf {...props} map={props.map} />}
    {props.count > 0 && <Facilities {...props} />}
    {props.count === 0 && (
      <>
        <Neighbours {...props} />
        <Business {...props} />
        <NothingHere {...props} />
      </>
    )}
    {props.sea && <AtSea {...props} sea={props.sea} />}
    <Section
      id="gaps"
      title={`What this site does not have for ${props.inText}`}
      intro="Some of it is published elsewhere, and the links lead there."
    >
      <MissingList items={props.gaps} />
    </Section>
    {props.count > 0 && (
      <>
        <Business {...props} />
        <Neighbours {...props} />
      </>
    )}
    <Section id="next" title="Where to go from here">
      <NextSteps steps={stepsFrom(props)} />
    </Section>
  </>
);

const Neighbours = ({ neighbours }: StateProps) => (
  <Section id="neighbours" title="The neighbours">
    <LinkList
      columns={2}
      links={neighbours.map(({ id, title, counts }) => ({
        to: `states/${id}`,
        label: title,
        note: counts,
      }))}
    />
  </Section>
);

const Top = ({
  id,
  title,
  inText,
  capital,
  zone,
  count,
  running,
  parts,
  only,
  outline,
}: StateProps) => (
  <PageTop
    place={{ above: [{ to: 'states' }], here: title }}
    title={title}
    lede={
      only ? (
        <>
          This site has one facility on record in {inText}:{' '}
          <SiteLink to={`assets/${only.id}`}>{only.name}</SiteLink> ({only.form}).
        </>
      ) : count ? (
        <>
          This site has {facilities(count)} on record in {inText}:{' '}
          {parts.map(({ text, place }, index) => (
            <Fragment key={place}>
              {index > 0 && (index === parts.length - 1 ? ' and ' : ', ')}
              <JumpLink to={place}>{text}</JumpLink>
            </Fragment>
          ))}
          .{' '}
          {running ? (
            <SiteLink to="assets" query={{ state: id, status: 'operating' }}>
              {running === count ? 'All' : running} of them
            </SiteLink>
          ) : (
            'None of them'
          )}{' '}
          {running < 2 ? 'is' : 'are'} reported as operating.
        </>
      ) : (
        `This site has no petroleum facility on record in ${inText}. That does not mean that there is none.`
      )
    }
    side={{
      label: `About ${inText}`,
      content: (
        <>
          <Facts
            facts={[
              { term: 'Capital', value: capital },
              {
                term: 'Zone',
                value: (
                  <SiteLink to="states" query={{ zone: zone.id }}>
                    {zone.label}
                  </SiteLink>
                ),
              },
            ]}
          />
          {outline && (
            <div class="states-outline">
              <MapLink id="states-place" still={outline} to="map" query={{ state: id }}>
                Open the large map at {inText}
              </MapLink>
            </div>
          )}
        </>
      ),
    }}
  >
    {count > 0 && (
      <p class="quiet">These are facilities that public sources name, not a full list.</p>
    )}
  </PageTop>
);

const NothingHere = ({ inText, noRecordMeans }: StateProps) => (
  <Section id="nothing" title="What that means">
    <div class="flow prose">
      <p>
        {noRecordMeans} So this page cannot say that {inText} has no depot, filling station or
        plant, only that no open document with a name and a place was found for one.
      </p>
      <p>
        NMDPRA, which regulates refining, transport, storage and sale, keeps public registers of
        licences and permits. Look there for a facility that is not here.
      </p>
      <LinkList
        links={[
          { to: 'guide/pia-authority', label: 'What NMDPRA does' },
          { to: 'guide/methods-map', label: 'What a record on this site needs' },
        ]}
      />
    </div>
  </Section>
);

// ---------- The map and the facilities ----------

const MapOf = ({
  id,
  inText,
  kinds,
  map,
  forms,
}: StateProps & { map: NonNullable<StateProps['map']> }) => (
  <Section
    id="map"
    title="On the map"
    sideLabel="The marks on the map, with the number of each"
    side={
      <>
        <div id="kinds">
          <LayerCounts
            layers={kinds.map(({ layer, count: own }) => ({
              id: layer.id,
              shape: layer.shape,
              group: layer.group,
              name: <JumpLink to={`kind-${layer.id}`}>{layer.label}</JumpLink>,
              count: own,
            }))}
          />
        </div>
        <ShapeLegend counts={forms} />
      </>
    }
  >
    <PlacedMap {...map} />
    <p class="states-link">
      <SiteLink to="map" query={{ state: id }}>
        Open the large map at {inText}
      </SiteLink>
    </p>
  </Section>
);

const Facilities = ({ id, inText, count, kinds, shared, statuses }: StateProps) => (
  <Section
    id="facilities"
    title={count === 1 ? 'The facility' : 'Every facility, by kind'}
    side={
      <div class="flow">
        <p>
          A status is what a source reported for the day beside it. “{statusNames['not-stated']}”
          means that the sources are silent, old or at odds. It does not mean closed.
        </p>
        {count > 1 && (
          <LinkList
            links={statuses.map(([status, own]) => ({
              to: 'assets',
              query: { state: id, status },
              label: statusNames[status],
              note: own,
            }))}
          />
        )}
        {shared > 0 && (
          <p>
            {count === 1 ? 'It lies' : shared === 1 ? 'One of them lies' : `${shared} of them lie`}{' '}
            in other states too, and {shared === 1 ? 'counts' : 'count'} in each.
          </p>
        )}
        <p class="states-alone">
          <SiteLink to="guide/methods-map">What a record needs</SiteLink>
        </p>
      </div>
    }
  >
    <div class="states-facilities">
      <Table
        caption={`Facilities on record in ${inText}`}
        phones="brief"
        groups={kinds.map(({ layer, count: own, records }) => ({
          id: `kind-${layer.id}`,
          title: (
            <>
              {layer.label} <span class="states-count">{own}</span>
              {own > records.length && (
                <small class="states-all">
                  The first {records.length} by name.{' '}
                  <SiteLink to="assets" query={{ layers: layer.id, state: id }}>
                    All {own} {kindInText(layer)}
                  </SiteLink>
                </small>
              )}
            </>
          ),
          rows: records.map((record) => ({ ...record, layer })),
        }))}
        rowId={(row) => row.id}
        columns={columns}
      />
    </div>
  </Section>
);

/** The columns of a facility, on land and at sea. */
const columns: Parameters<typeof Table<SeaRow>>[0]['columns'] = [
  {
    head: 'Facility',
    cell: ({ id, name, layer, status, precision, what, also }) => (
      <LayerShape
        shape={layer.shape}
        group={layer.group}
        state={shapeState(status)}
        approximate={isApproximate(precision)}
      >
        <SiteLink to={`assets/${id}`}>{name}</SiteLink>
        <small class="states-what">
          {what}
          {also.length > 0 && ` Also in ${formatList(also)}.`}
        </small>
      </LayerShape>
    ),
  },
  { head: 'Operator', named: true, cell: ({ operator }) => operator },
  {
    head: 'Status',
    oneLine: true,
    small: true,
    cell: ({ status, statusAsOf }) => describeStatus(status, statusAsOf),
  },
];

const AtSea = ({
  inText,
  sea: { records, count },
}: StateProps & { sea: NonNullable<StateProps['sea']> }) => (
  <Section
    id="sea"
    title="Off the coast"
    intro={
      `A facility at sea lies in no state on this site, so none of them counts above. ` +
      (count
        ? `${count === 1 ? 'This one lies off' : 'These lie off'} ${inText}, or ${count === 1 ? 'belongs' : 'belong'} with a facility there.`
        : `No record at sea names ${inText} as its place.`)
    }
  >
    {records.length > 0 && (
      <div class="states-facilities">
        <Table
          caption={`Facilities at sea near ${inText}`}
          phones="brief"
          rows={records}
          rowId={({ id }) => id}
          columns={columns}
        />
      </div>
    )}
    <p class="states-link">
      {count > records.length && `These are the first ${records.length} of ${count}. `}
      <SiteLink to="assets" query={{ q: 'offshore' }}>
        Look for “offshore” in the list of facilities
      </SiteLink>
    </p>
  </Section>
);

// ---------- What to do with it ----------

const Business = ({ inText, routes }: StateProps) => (
  <Section
    id="business"
    title={`If you plan a business in ${inText}`}
    intro={
      routes.length
        ? 'These routes go with what is on record here. Each has the permits, the steps and the federal fees. A record does not mean that its owner buys, sells or has work to give.'
        : 'Nothing on record here points to one route more than to another. Each has its permits, its steps and the federal fees.'
    }
  >
    {routes.length > 0 && (
      <NextSteps
        steps={routes.map(({ id, name, fits }) => ({
          to: `business/${id}`,
          label: name,
          note: fits,
        }))}
      />
    )}
    <p class="states-button">
      <LinkButton to="business">See all business routes</LinkButton>
    </p>
  </Section>
);

/** The rules on host communities name fields, pipelines, refineries, tank farms and gas plants. */
const withoutTrust = ['power', 'cng'];

function stepsFrom({ id, count, kinds }: StateProps) {
  return [
    ...(count > 1
      ? [
          {
            to: 'assets',
            query: { state: id },
            label: 'Filter these facilities',
            note: 'By name, operator and kind, in one list',
          },
        ]
      : []),
    ...(kinds.some(({ layer }) => !withoutTrust.includes(layer.id))
      ? [
          {
            to: 'guide/pia-host-community-trusts',
            label: 'Read what companies owe host communities',
            note: 'The trusts that the Petroleum Industry Act sets up, and who pays into them',
          },
        ]
      : []),
    {
      to: 'explore',
      label: 'See the national figures',
      note: 'Oil, gas, rigs and fuel by month, for the whole country',
    },
    { to: 'states', label: 'Compare the states', note: 'What is on record in each, by zone' },
  ];
}
