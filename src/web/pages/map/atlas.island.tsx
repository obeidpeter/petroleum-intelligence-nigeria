import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { linkAddress, type Query } from '../../../shared/links.ts';
import type { MapLayer } from '../../../shared/map-records.ts';
import type { RecordDetails } from '../../../shared/record-details.ts';
import { TextButton } from '../../components/button/button.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { useMapContent } from '../../components/map/files.ts';
import { filterRecords, isFiltered } from '../../components/map/filter.ts';
import { LiveMap, type MapControls } from '../../components/map/live-map.tsx';
import type { Still } from '../../components/map/still.ts';
import { boxOfState, viewNames, type Box, type ViewName } from '../../components/map/view.ts';
import { Empty, ProblemLine } from '../../components/message/message.tsx';
import { useAddress } from '../../lib/address.ts';
import { useAnnouncement } from '../../lib/announcement.ts';
import { useFocusAfterRender } from '../../lib/focus.ts';
import { writeQuery } from '../../lib/query.ts';
import { useDetails } from './details.ts';
import { Filters } from './filters.tsx';
import { FacilityList } from './list.tsx';
import { findChosen, listRecords, tickedLayers, type Chosen, type Listing } from './listing.ts';
import { mapParameters, type MapValues } from './parameters.ts';
import { RecordPane, SummaryPane } from './record-pane.tsx';
import { countWords, describeSubject, titleOf } from './words.ts';

export interface AtlasProps {
  start: MapValues;
  still: Still;
  layers: readonly MapLayer[];
  states: readonly { id: string; name: string }[];
  /** The list and the counts as the worker worked them out. */
  listing: Listing;
  chosen?: Chosen & { details: RecordDetails };
}

/** It writes what is chosen into the address, and needs no names of records for that. */
const parameters = mapParameters({ layers: {}, states: {}, facilities: {} });
const everything = { layers: [], state: '', status: '' as const, q: '' };

/** What a phone shows below the map, one at a time. A wide screen shows all of it. */
type Tab = 'record' | 'list' | 'layers';
const phoneScreen = 'not all and (min-width: 62.5em)';

/** The list, the map and the record are three views of one choice, which the address keeps. */
export default function Atlas({
  start,
  still,
  layers,
  states,
  listing: first,
  chosen,
}: AtlasProps) {
  const [values, setValues] = useState(start);
  const change = (part: Partial<MapValues>) => setValues((last) => ({ ...last, ...part }));
  useAddress(values, parameters);

  // ---------- What is shown ----------

  const loaded = useMapContent();
  const content = loaded.state === 'ready' ? loaded.content : undefined;
  const { layers: chosenLayers, state, status, q, asset } = values;
  const filter = { layers: chosenLayers, state, status, q };
  const filterKey = JSON.stringify(filter);
  const records = useMemo(
    () =>
      content && {
        records: content.places.map(({ record }) => record),
        layers: content.layers,
        states: content.ground.states,
      },
    [content],
  );
  const listing = useMemo(
    () => (records ? listRecords(records, filter) : first),
    [records, filterKey],
  );
  // Until the records are there, the list is the one that the worker wrote.
  const isBehind =
    !records &&
    filterKey !==
      JSON.stringify({
        layers: start.layers,
        state: start.state,
        status: start.status,
        q: start.q,
      });

  const open = useMemo(
    () =>
      records ? findChosen(records.records, asset) : asset === start.asset ? chosen : undefined,
    [records, asset],
  );
  const layer = layers.find(({ id }) => id === open?.record.layer);
  const details = useDetails(asset, chosen && { id: chosen.record.id, details: chosen.details });
  const filters = writeQuery(filter, parameters);
  const inState = states.find(({ id }) => id === state);

  const subject = {
    layers: layers.filter(({ id }) => chosenLayers.includes(id)).map(({ label }) => label),
    state: inState?.name,
    status,
    q: q.trim(),
  };
  useEffect(() => {
    if (values !== start) document.title = titleOf(subject, open?.record.name);
  }, [filterKey, open]);

  // ---------- What the reader does ----------

  const [tab, setTab] = useState<Tab>(start.asset ? 'record' : 'list');
  const controls = useRef<MapControls>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pane = useRef<HTMLElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLParagraphElement>(null);
  const path = useRef<HTMLOListElement>(null);
  /** On a phone the list and the layers share one place. The list stays where it was read. */
  const readUntil = useRef(0);
  const openTab = (next: Tab) => {
    if (tab === 'list') readUntil.current = side.current?.scrollTop ?? 0;
    setTab(next);
  };
  useLayoutEffect(() => {
    if (side.current && matchMedia(phoneScreen).matches)
      side.current.scrollTop = tab === 'list' ? readUntil.current : 0;
  }, [tab]);
  useLayoutEffect(() => {
    readUntil.current = 0;
  }, [filterKey]);
  const focusSoon = useFocusAfterRender();
  const current = () => list.current?.querySelector<HTMLElement>('[aria-current]');

  /** Where the map was pressed, the record is read next. In the list, the keyboard goes on there. */
  const choose = (id: string, from: 'map' | 'list' | 'record') => {
    change({ asset: id });
    openTab('record');
    const staysInList = from === 'list' && !matchMedia(phoneScreen).matches;
    picked.current = staysInList ? id + filterKey : '';
    if (!staysInList) focusSoon(() => heading.current);
  };
  /** The facility that was chosen in the list beside its record, until a filter changes. */
  const picked = useRef('');
  const goBack = () => {
    openTab('list');
    focusSoon(() => current() ?? count.current);
  };
  /** Shown as soon as the map has followed the new filters. */
  const nextView = useRef<ViewName | 'home' | Box | undefined>(undefined);
  const show = (view: ViewName | 'home' | Box, part: Partial<MapValues> = {}) => {
    nextView.current = view;
    // A new object, so that the effect below runs also when nothing else changes.
    change(part);
  };
  useEffect(() => {
    if (nextView.current) controls.current?.show(nextView.current);
    nextView.current = undefined;
  }, [values]);
  /** One step back in the line above the map, whose link is then a word without a link. */
  const showPlace = (id: string) => {
    const shape = content?.ground.states.find((item) => item.id === id);
    show(shape ? boxOfState(shape) : 'home', { state: id, asset: '' });
    focusSoon(() => path.current?.querySelector<HTMLElement>('[aria-current]'));
  };

  useLayoutEffect(() => {
    if (pane.current) pane.current.scrollTop = 0;
  }, [asset]);
  useEffect(() => {
    // The list stays where it is when the name was pressed there.
    const entry = current();
    const box = list.current;
    if (!entry || !box || entry === document.activeElement) return;
    const top = entry.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + entry.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = top - box.clientHeight / 3;
  }, [asset]);

  /** The page can follow a link itself once it has the records. */
  const canFollow = records !== undefined;
  // Drawn again only when it changes, and not with every step of the map.
  const names = useMemo(
    () => (
      <FacilityList
        rows={listing.rows}
        layers={layers}
        filters={filters}
        current={asset}
        onChoose={canFollow ? (id) => choose(id, 'list') : undefined}
      />
    ),
    [listing, asset, canFollow],
  );

  const ticked = tickedLayers(
    chosenLayers,
    layers.map(({ id }) => id),
  ).length;
  const tabs: [id: Tab, label: string][] = [
    ['record', 'Record'],
    ['list', `List (${listing.found})`],
    ['layers', `Layers (${ticked} of ${layers.length})`],
  ];
  const clear = () => change(everything);
  const counted =
    isBehind && loaded.state !== 'failed'
      ? 'Loading the list'
      : `${countWords(listing.found, listing.total)}${listing.found === listing.total ? ' from public sources' : ''}`;
  // Not with every letter, and after a choice the list says where the record is.
  const heard = useAnnouncement(
    open && picked.current === asset + filterKey
      ? `The record of ${open.record.name} is shown. The next link leads to it.`
      : counted,
  );
  return (
    <div
      class={['map', listing.found > 60 && 'map-long', open && 'map-chosen']
        .filter(Boolean)
        .join(' ')}
      data-tab={tab}
    >
      <h1 class="map-title">Facilities on the map</h1>
      <div class="map-tabs" role="group" aria-label="Below the map" data-needs-script>
        {tabs.map(([id, label]) => (
          <button
            type="button"
            class="map-tab"
            aria-pressed={id === tab}
            onClick={() => openTab(id)}
            key={id}
          >
            {label}
          </button>
        ))}
      </div>

      <div class="map-side" ref={side}>
        <Filters
          action={linkAddress('map', {}, 'map-results')}
          values={values}
          layers={layers}
          states={states}
          longest={parameters.q.longest}
          listing={listing}
          isForm={loaded.state === 'failed'}
          onChange={change}
          onSubmit={() => canFollow}
        />
        <div class="map-list-head" id="map-results">
          {isFiltered(filter) && <p class="print-only">{describeSubject(subject)}</p>}
          <p id="map-count" tabindex={-1} ref={count}>
            {counted}
          </p>
          {isFiltered(filter) && (
            <SiteLink
              to={asset ? `map/${asset}` : 'map'}
              onFollow={
                canFollow
                  ? () => {
                      clear();
                      focusSoon(() => count.current);
                    }
                  : undefined
              }
            >
              Clear the filters
            </SiteLink>
          )}
        </div>
        <p class="sr" role="status">
          {heard}
        </p>
        {loaded.state === 'failed' && isBehind && (
          <ProblemLine>
            This is still the list from before, because the new one did not load. The button above
            asks for it again.
          </ProblemLine>
        )}
        <JumpLink class="skip map-skip" to="map-middle">
          Skip the list
        </JumpLink>
        <div class="map-list" ref={list} {...(isBehind ? { 'data-live-stale': '' } : {})}>
          {listing.rows.length ? (
            <>
              {names}
              <p class="map-link map-table-link">
                <SiteLink to="assets" query={filters}>
                  Show the list as a table
                </SiteLink>
              </p>
            </>
          ) : (
            <Empty title="No facility fits the filters">
              A public source may not describe it yet.
            </Empty>
          )}
        </div>
        <p class="map-left-out print-only note">
          The list is left out of the print because it is long. It prints when a state, a layer or a
          name is chosen, and as a table from the page with the list.
        </p>
      </div>

      <div class="map-middle" id="map-middle" tabindex={-1}>
        <div class="map-bar">
          <nav aria-label="Place on the map">
            <ol class="map-path" role="list" ref={path}>
              {open || inState ? (
                <li>
                  <SiteLink
                    to="map"
                    query={writeQuery({ ...filter, state: '' }, parameters)}
                    onFollow={canFollow ? () => showPlace('') : undefined}
                  >
                    Nigeria
                  </SiteLink>
                </li>
              ) : (
                <li>
                  <span aria-current="location" tabindex={-1}>
                    Nigeria
                    {!values.at && (
                      <span class="map-on-phone">: the coast and the Niger Delta</span>
                    )}
                  </span>
                </li>
              )}
              <StateStep
                open={open}
                state={inState}
                states={states}
                filters={filters}
                onState={canFollow ? showPlace : undefined}
              />
              {open && (
                <li>
                  <span aria-current="location" tabindex={-1}>
                    {open.record.name}
                  </span>
                </li>
              )}
            </ol>
          </nav>
          <div class="map-views" data-needs-script>
            {viewNames
              .filter(({ id }) => views.includes(id))
              .map(({ id, label }) => (
                <TextButton onClick={() => show(id, { state: '' })} key={id}>
                  {label}
                </TextButton>
              ))}
          </div>
        </div>
        <div class="map-place">
          <LiveMap
            id="map-main"
            still={still}
            home="nigeria"
            onPhone="coast"
            homeLabel="Show the whole country"
            isPage
            filter={filter}
            chosen={asset}
            place={values.at}
            onChoose={(id) => choose(id, 'map')}
            onState={(id) =>
              // A press beside the facility is about the state, and no longer about the facility.
              change({ state: id, ...(open?.record.states.includes(id) ? {} : { asset: '' }) })
            }
            onClear={() => {
              // The button goes away with the message that it stands in.
              controls.current?.focus();
              clear();
            }}
            onMove={(at) => change({ at })}
            controls={controls}
          />
        </div>
      </div>

      <section
        class="map-record"
        id="map-record"
        tabindex={-1}
        aria-labelledby="map-record-title"
        ref={pane}
      >
        {open && layer ? (
          <RecordPane
            chosen={open}
            layer={layer}
            states={states}
            loaded={details}
            filters={filters}
            isShown={filterRecords([open.record], filter, { layers, states }).length > 0}
            heading={heading}
            onZoom={() => {
              controls.current?.showRecord(asset);
              controls.current?.focus();
            }}
            onBack={goBack}
            onRecord={canFollow ? (id) => choose(id, 'record') : undefined}
            onState={canFollow ? (id) => change({ state: id }) : undefined}
          />
        ) : (
          <SummaryPane
            listing={listing}
            state={inState}
            isNarrowed={isFiltered({ layers: chosenLayers, status, q })}
            status={status}
            filters={filters}
            onStatus={canFollow ? (next) => change({ status: next }) : undefined}
            heading={heading}
          />
        )}
      </section>
    </div>
  );
}

const views: readonly ViewName[] = ['delta', 'lagos', 'offshore'];

interface StepProps {
  open: Chosen | undefined;
  /** The state that the filters name. */
  state: { id: string; name: string } | undefined;
  states: readonly { id: string; name: string }[];
  filters: Query;
  onState: ((id: string) => void) | undefined;
}

/** The state between the country and the record. A record in more than one state names none. */
function StateStep({ open, state, states, filters, onState }: StepProps) {
  const own = open?.record.states ?? [];
  const step =
    !open || (state && own.includes(state.id))
      ? state
      : states.find(({ id }) => own.length === 1 && id === own[0]);
  if (!step) return null;
  return (
    <li>
      {open ? (
        <SiteLink
          to="map"
          query={{ ...filters, state: step.id }}
          onFollow={onState && (() => onState(step.id))}
        >
          {step.name}
        </SiteLink>
      ) : (
        <span aria-current="location" tabindex={-1}>
          {step.name}
        </span>
      )}
    </li>
  );
}
