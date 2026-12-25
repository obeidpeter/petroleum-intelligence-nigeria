// What the pages about a business show, worked out from the records for one request.
import { nextDates } from '../../../shared/calendar.ts';
import { findFee } from '../../../shared/costs.ts';
import { formatLocator } from '../../../shared/format.ts';
import { gasLayers, mapTargets, type Query } from '../../../shared/links.ts';
import { oncePer } from '../../../shared/once.ts';
import { recordsMap } from '../../components/map/maps.ts';
import type { Still } from '../../components/map/still.ts';
import { authorityOf } from '../../lib/authorities.ts';
import { citedSource } from '../../lib/cites.ts';
import { datedItem } from '../../lib/dates.ts';
import { feePlace } from '../../lib/fees.ts';
import { linkLabel } from '../../lib/link-label.ts';
import type { PageRequest } from '../../lib/page.ts';
import { readQuery, writeQuery } from '../../lib/query.ts';
import type { Site } from '../../lib/site.ts';
import { termsOn } from '../../lib/uses.ts';
import type { HubProps } from './hub.tsx';
import { inWords, parametersOf } from './parameters.ts';
import { assumptionsOf, grantorsOf, planOf, type Line, type Plan, type Route } from './plan.ts';
import type { CostLine, RouteProps } from './route.tsx';
import { openingOf, tasksOf } from './tasks.ts';

// ---------- All businesses ----------

export const loadHub = (site: Site): HubProps => ({
  groups: tasksOf(site),
  businesses: inOrder(site).map(({ id, name, permits, stopIf = [] }) => {
    const main = permits.filter((permit) => permit.main);
    return {
      id,
      name,
      licences: main.map(({ title }) => title),
      authorities: grantorsOf(main),
      stopIf: stopIf[0],
    };
  }),
  regulators: { midstream: authorityOf(site, 'NMDPRA'), upstream: authorityOf(site, 'NUPRC') },
  feesFrom: [...new Set(site.fees.map(({ authority }) => shortName(authority)))].sort(),
  checkedOn: site.site.checkedOn,
});

/** The routes as the tasks above the table name them, so that a reader finds them again. */
function inOrder(site: Site): readonly Route[] {
  const ids = tasksOf(site).flatMap(({ tasks }) => tasks.map(({ route }) => route));
  return [...new Set(ids)].map((id) => site.get('routes', id));
}

/** "NMDPRA" for "Nigerian Midstream and ... Authority (NMDPRA)". */
const shortName = (authority: string) => /\(([^()]+)\)$/.exec(authority)?.[1] ?? authority;

// ---------- One business ----------

const routeStaticCache = oncePer((site: Site) => {
  const onPlaces = ({ id }: Route['steps'][number]) => id === 'intelligence';
  const cache = new WeakMap<
    Route,
    {
      parameters: ReturnType<typeof parametersOf>;
      opening: ReturnType<typeof openingOf>;
      deciders: ReturnType<typeof grantorsOf>;
      advice: Route['steps'];
      documents: ReturnType<typeof documentsOf>;
      terms: RouteProps['terms'];
      map: RouteProps['map'];
      guides: ReturnType<typeof guidesFor>;
    }
  >();
  return (route: Route) => {
    let found = cache.get(route);
    if (!found) {
      found = {
        parameters: parametersOf(route),
        opening: openingOf(route),
        deciders: grantorsOf(route.permits.filter(({ main }) => main)),
        advice: route.steps.filter((step) => !onPlaces(step)),
        documents: documentsOf(site, route),
        terms: termsOn(site, `business/${route.id}`).map(({ id, term }) => ({
          to: `glossary/${id}`,
          label: term,
        })),
        map: { ...placesOf(site, route), text: route.steps.find(onPlaces)?.text },
        guides: guidesFor(site, route),
      };
      cache.set(route, found);
    }
    return found;
  };
});

export function loadRoute({ site, query, today }: PageRequest, route: Route): RouteProps {
  const own = routeStaticCache(site)(route);
  const { parameters } = own;
  const { values: picked, notices } = readQuery(query, parameters);
  const plan = planOf(route, site.fees, picked);
  const show = (line: Line): CostLine => toCostLine(site, line);
  const { later } = plan;
  /** What is paid once a permit has run out is told by how long it holds. */
  const holdsFor = (line: Line) =>
    plan.steps.find(({ lines }) => lines.some(({ id }) => id === line.id))?.permit.validity;

  return {
    id: route.id,
    name: route.name,
    opening: own.opening,
    promise: route.promise,
    reviewedOn: route.reviewedOn,
    choices: route.choices ?? [],
    picked,
    answers: inWords(route, picked),
    isStart: Object.keys(writeQuery(picked, parameters)).length === 0,
    notices,
    licences: plan.main.map(({ id, title, optional = false }) => ({ id, title, optional })),
    authorities: plan.authorities.map((name) => authorityOf(site, name)),
    deciders: own.deciders,
    totals: plan.lawTotals,
    unconfirmed: plan.unconfirmed.map(({ id, name, authority, yearly, note, link, cites }) => ({
      id,
      name,
      authority,
      amount: yearly,
      note,
      to: link,
      sources: cites.map((cite) => citedSource(site, cite)),
    })),
    assumptions: { firstYear: assumptionsOf(plan.law), later: assumptionsOf(later.yearly) },
    steps: stepsOf(site, plan),
    unplaced: plan.unplaced,
    feeTables: feeTablesOf(site, [...plan.law, ...plan.optional]),
    law: plan.law.map(show),
    optional: plan.optional.map(show),
    quotes: plan.quotes.map(({ id, label, note }) => ({ id, label, ...(note ? { note } : {}) })),
    later: {
      yearly: later.yearly.map(show),
      totals: later.totals,
      optional: later.optional.map(show),
      again: togetherAgain(later.again),
      open: later.open.filter((line) => !holdsFor(line)).map(show),
    },
    validity: plan.steps.flatMap(({ permit: { id, title, main, validity }, lines }) =>
      validity && (main || lines.some((line) => later.open.some((open) => open.id === line.id)))
        ? [{ id, title, validity }]
        : [],
    ),
    allowances: plan.estimates.length
      ? {
          lines: plan.estimates.map(show),
          startup: route.startup,
          workingCapital: route.workingCapital,
          workingCapitalBasis: route.workingCapitalBasis,
        }
      : undefined,
    costNote: route.costNote,
    stopIf: route.stopIf ?? [],
    advice: own.advice,
    documents: own.documents,
    dates: datesOf(site, route, plan, today),
    today,
    terms: own.terms,
    map: own.map,
    guides: own.guides,
  };
}

/** What the documents say about paying again. A fee and its charge have the same words, told once. */
function togetherAgain(again: Plan['later']['again']): RouteProps['later']['again'] {
  const labels = new Map<string, string[]>();
  for (const { line, text, optional } of again) {
    const name = optional ? `${line.label} (only if it applies)` : line.label;
    labels.set(text, [...(labels.get(text) ?? []), name]);
  }
  return [...labels].map(([text, of]) => ({ of, text }));
}

/** The steps, with the full name of an authority where the page first has it. */
function stepsOf(site: Site, { steps }: Plan): RouteProps['steps'] {
  const named = new Set<string>();
  return steps.map(({ permit, lines }) => {
    const { name, full } = authorityOf(site, permit.authority);
    const { link } = permit;
    const authority = full && !named.has(name) ? `${full} (${name})` : name;
    named.add(name);
    return {
      permit,
      authority,
      lines,
      // Another business has the fees of a step that has none here.
      ...(link
        ? {
            [link.startsWith('business/') && !lines.length ? 'elsewhere' : 'link']: {
              to: link,
              label: linkLabel(site, link),
            },
          }
        : {}),
      sources: permit.cites.map((cite) => citedSource(site, cite)),
    };
  });
}

function toCostLine(site: Site, line: Line): CostLine {
  const { fee } = line;
  const table = fee && site.find('fees', fee.table);
  const row = fee && findFee(site.fees, fee);
  return {
    id: line.id,
    label: line.label,
    ...(line.note ? { note: line.note } : {}),
    ...(line.amount ? { amount: line.amount } : {}),
    ...(table && row
      ? {
          fee: {
            place: feePlace(fee),
            name: site.get('sources', table.source).shortLabel,
            locator: formatLocator(row.locator),
          },
        }
      : {}),
    ...(line.source ? { price: citedSource(site, { source: line.source }) } : {}),
  };
}

/** The documents of a route that neither a step nor a fee names. Its texts speak of some of them. */
function documentsOf(site: Site, { sources, permits, costs }: Route) {
  const named = new Set([
    ...permits.flatMap(({ cites }) => cites.map(({ source }) => source)),
    ...costs.map(({ fee }) => fee && site.get('fees', fee.table).source),
  ]);
  return sources
    .filter((source) => !named.has(source))
    .map((source) => citedSource(site, { source }));
}

/** The tables that hold the fees of a route. */
const feeTablesOf = (site: Site, lines: readonly Line[]) => {
  const ids = new Set(lines.map(({ fee }) => fee?.table));
  return site.fees.filter(({ id }) => ids.has(id)).map(({ id, title }) => ({ id, name: title }));
};

/**
 * The dates of the business and of the permits that these picks need, each once. What runs out
 * comes first, the main permits before the others: their day is the reader's own, so no other page
 * can remind of it. The rest follows by the next day that it comes round, and what only a rule sets
 * stands last.
 */
function datesOf(site: Site, { dates = [] }: Route, { steps }: Plan, today: string) {
  const permits = steps.map(({ permit }) => permit);
  const ids = [
    ...permits.filter(({ main }) => main).flatMap((permit) => permit.dates ?? []),
    ...permits.flatMap((permit) => permit.dates ?? []),
    ...dates,
  ];
  const all = [...new Set(ids)].map((id) => {
    const event = site.get('calendar', id);
    const [next] = nextDates(event, today, 1);
    const renewal = event.task === 'renew';
    return { renewal, day: next?.date ?? '9', item: datedItem(site, event, next, today) };
  });
  return [
    ...all.filter(({ renewal }) => renewal),
    ...all
      .filter(({ renewal }) => !renewal)
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)),
  ].map(({ item }) => item);
}

interface Places {
  /** The map with the layers that the places stand in. */
  link: { query: Query; label: string };
  /** What is marked: single records, and each kind with how many of it there are. */
  marked: { to: string; label: string; note?: string | number }[];
  /** Left out for a place or two, which a list names better than a map. */
  still?: Still;
}

/** With fewer places than this, a map would be empty ground with a mark on it. */
const leastOnMap = 3;

/** The places that a route sends its reader to: single records, layers, or both. */
function placesOf(site: Site, route: Route): Places {
  const targets = mapTargets(route);
  const wanted = targets.flatMap((target) => (target === 'gas' ? gasLayers : target));
  const layers = site.layers.filter(({ id }) => wanted.includes('all') || wanted.includes(id));
  const single = targets.flatMap((target) => site.find('assets', target) ?? []);
  const inLayers = assetsByLayer(site);
  const ids = [
    ...new Set([
      ...single.map(({ id }) => id),
      ...layers.flatMap(({ id }) => inLayers.get(id) ?? []),
    ]),
  ];
  const kinds = site.layers.filter(
    (layer) => layers.includes(layer) || single.some((asset) => asset.layer === layer.id),
  );
  const [only] = ids.length === 1 ? ids : [];
  return {
    link: only
      ? { query: { asset: only }, label: 'Open it on the map' }
      : {
          query: kinds.length < site.layers.length ? { layers: kinds.map(({ id }) => id) } : {},
          label: single.length
            ? 'Open the map with everything of these kinds'
            : 'Open these places on the map',
        },
    marked: [
      ...single.map(({ id, name, geography }) => ({
        to: `assets/${id}`,
        label: name,
        note: geography,
      })),
      ...layers.map(({ id, label }) => ({
        to: `map/${id}`,
        label,
        note: inLayers.get(id)?.length ?? 0,
      })),
    ],
    ...(ids.length < leastOnMap
      ? {}
      : {
          still: recordsMap(site, {
            label: `Map with the facilities on record: ${[...single.map(({ name }) => name), ...layers.map(({ label }) => label)].join(', ')}`,
            ids,
          }),
        }),
  };
}

/**
 * Draws the maps that several routes share, which would take a third of the first page with them.
 * The others wait for their page, because the start of the worker has a limit as well.
 */
export function prepareMaps(site: Site): void {
  const seen = new Set<string>();
  const shared = new Map<string, Route>();
  for (const route of site.routes) {
    const places = mapTargets(route).join();
    if (seen.has(places)) shared.set(places, route);
    seen.add(places);
  }
  for (const route of shared.values()) placesOf(site, route);
}

const assetsByLayer = oncePer((site: Site) => {
  const ids = new Map<string, string[]>();
  for (const { id, layer } of site.assets) ids.set(layer, [...(ids.get(layer) ?? []), id]);
  return ids;
});

/** The sections of the guide that name this business. */
const guidesFor = (site: Site, { id }: Route) =>
  site.guide
    .filter(({ related = [] }) => related.includes(`business/${id}`))
    .map((section) => ({
      to: `guide/${section.id}`,
      label: linkLabel(site, `guide/${section.id}`),
    }));
