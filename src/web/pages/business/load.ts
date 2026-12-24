// What the pages about a business show, worked out from the records for one request.
import { nextDates } from '../../../shared/calendar.ts';
import { findFee } from '../../../shared/costs.ts';
import { formatLocator } from '../../../shared/format.ts';
import { gasLayers } from '../../../shared/links.ts';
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
import { unconfirmedOf } from './unconfirmed.ts';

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

export function loadRoute({ site, query, today }: PageRequest, route: Route): RouteProps {
  const parameters = parametersOf(route);
  const { values: picked, notices } = readQuery(query, parameters);
  const plan = planOf(route, site.fees, picked);
  const number = new Map(plan.steps.map(({ permit }, index) => [permit.id, index + 1]));
  const show = (line: Line): CostLine => toCostLine(site, line, number);
  /** The price of a renewal is told in the note of the fee, or else in the text of its step. */
  const showRenewed = (line: Line): CostLine => {
    const place = plan.steps.find(({ lines }) => lines.some(({ id }) => id === line.id));
    return line.note || !place
      ? show(line)
      : show({ ...line, step: place.permit.id, isOfStep: true });
  };
  // This one stands beside the map.
  const onPlaces = ({ id }: Route['steps'][number]) => id === 'intelligence';
  const { later } = plan;
  /** What is paid once a permit has run out is told by how long it holds. */
  const holdsFor = (line: Line) =>
    plan.steps.find(({ lines }) => lines.some(({ id }) => id === line.id))?.permit.validity;
  const unconfirmed = unconfirmedOf(site, route, plan);

  return {
    id: route.id,
    name: route.name,
    opening: openingOf(route),
    promise: route.promise,
    reviewedOn: route.reviewedOn,
    choices: route.choices ?? [],
    picked,
    answers: inWords(route, picked),
    isStart: Object.keys(writeQuery(picked, parameters)).length === 0,
    notices,
    licences: plan.main.map(({ id, title, optional = false }) => ({ id, title, optional })),
    authorities: plan.authorities.map((name) => authorityOf(site, name)),
    deciders: grantorsOf(route.permits.filter(({ main }) => main)),
    totals: plan.lawTotals,
    ...(unconfirmed ? { unconfirmed } : {}),
    assumptions: { firstYear: assumptionsOf(plan.law), later: assumptionsOf(later.yearly) },
    doubts: plan.steps.flatMap(({ permit: { id, text } }, index) =>
      /does not say whether one applicant pays/.test(text) ? [{ to: id, number: index + 1 }] : [],
    ),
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
      otherFee: later.otherFee.map(showRenewed),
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
    advice: route.steps.filter((step) => !onPlaces(step)),
    documents: documentsOf(site, route),
    dates: [...datesOf(site, route, today), ...renewalsOf(site, route)],
    today,
    terms: termsOn(site, `business/${route.id}`).map(({ id, term }) => ({
      to: `glossary/${id}`,
      label: term,
    })),
    map: { ...placesOf(site, route.atlasTarget), text: route.steps.find(onPlaces)?.text },
    guides: guidesFor(site, route),
  };
}

/** The steps, with the full name of an authority where the page first has it. */
function stepsOf(site: Site, { steps }: Plan): RouteProps['steps'] {
  const named = new Set<string>();
  return steps.map(({ permit, lines }) => {
    const { name, full } = authorityOf(site, permit.authority);
    const authority = full && !named.has(name) ? `${full} (${name})` : name;
    named.add(name);
    // "See the LPG refilling plant route": its page has the fees.
    const elsewhere = site.routes.find((other) => permit.text.includes(`the ${other.name} route`));
    return {
      permit,
      authority,
      lines,
      ...(elsewhere && !lines.length
        ? { elsewhere: { to: `business/${elsewhere.id}`, label: elsewhere.name } }
        : {}),
      sources: permit.cites.map((cite) => citedSource(site, cite)),
    };
  });
}

/** Where the fees of a line stand in their table. A line can cover several rows. */
const locatorsOf = (site: Site, fees: Line['fees']) =>
  [...new Set(fees.flatMap((fee) => findFee(site.fees, fee)?.locator ?? []))]
    .map(formatLocator)
    .join('; ');

function toCostLine(site: Site, line: Line, number: ReadonlyMap<string, number>): CostLine {
  const [fee] = line.fees;
  const table = fee && site.find('fees', fee.table);
  const row = fee && findFee(site.fees, fee);
  const step = line.isOfStep && line.step && number.get(line.step);
  return {
    id: line.id,
    label: line.label,
    ...(line.note ? { note: line.note } : {}),
    ...(line.amount ? { amount: line.amount } : {}),
    ...(line.per ? { per: line.per } : {}),
    ...(step ? { step: { to: line.step ?? '', number: step } } : {}),
    ...(table && row
      ? {
          fee: {
            place: feePlace(fee),
            name: site.get('sources', table.source).shortLabel,
            locator: locatorsOf(site, line.fees),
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
    ...permits.map(({ fee, fees: [one = fee] = [] }) => one && site.get('fees', one.table).source),
  ]);
  return sources
    .filter((source) => !named.has(source))
    .map((source) => citedSource(site, { source }));
}

/** The tables that hold the fees of a route. */
const feeTablesOf = (site: Site, lines: readonly Line[]) => {
  const ids = new Set(lines.flatMap(({ fees }) => fees.map(({ table }) => table)));
  return site.fees.filter(({ id }) => ids.has(id)).map(({ id, title }) => ({ id, name: title }));
};

/** Each date once, on the next day that it comes round. One that only a rule sets stands last. */
function datesOf(site: Site, { dates = [] }: Route, today: string) {
  const items = dates.map((id) => {
    const event = site.get('calendar', id);
    const [next] = nextDates(event, today, 1);
    return { day: next?.date ?? '9', item: datedItem(site, event, next, today) };
  });
  return items.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).map(({ item }) => item);
}

/**
 * A permit that ends a year after its issue has no day in the calendar, because each has its own.
 * What the permit itself says about that stands with the dates.
 */
const renewalsOf = (site: Site, { permits }: Route): RouteProps['dates'] =>
  permits
    .filter(({ main, validity }) => main && validity?.includes('anniversary'))
    .map(({ id, title, validity, cites }) => ({
      id: `renew-${id}`,
      when: 'Before the anniversary of its issue date',
      title: `Renewal: ${title}`,
      note: validity,
      sources: cites.map((cite) => citedSource(site, cite)),
    }));

interface Places {
  /** What the map link leads to: "map/depot". */
  to: string;
  /** What is marked: one record, or each kind with how many of it there are. */
  marked: { to: string; label: string; note?: string | number }[];
  /** Left out for a place or two, which a list names better than a map. */
  still?: Still;
}

/** With fewer places than this, a map would be empty ground with a mark on it. */
const leastOnMap = 3;

/** The places that a route sends its reader to: one record, one layer, or several. */
function placesOf(site: Site, target: string): Places {
  const wanted = target === 'all' ? undefined : target === 'gas' ? gasLayers : [target];
  const layers = site.layers.filter(({ id }) => !wanted || wanted.includes(id));
  const shown = assetsByLayer(site);
  const ids = site.find('assets', target)
    ? [target]
    : layers.flatMap(({ id }) => shown.get(id) ?? []);
  const to = `map/${target}`;
  if (ids.length < leastOnMap)
    return {
      to,
      marked: ids.map((id) => {
        const { name, geography } = site.get('assets', id);
        return { to: `assets/${id}`, label: name, note: geography };
      }),
    };
  return {
    to,
    marked: layers.map(({ id, label }) => ({
      to: `map/${id}`,
      label,
      note: shown.get(id)?.length ?? 0,
    })),
    still: recordsMap(site, {
      label: `Map with the facilities on record: ${layers.map(({ label }) => label).join(', ')}`,
      ids,
    }),
  };
}

/**
 * Draws the map that several routes share, which would take a third of the first page with it. The
 * others wait for their page, because the start of the worker has a limit as well.
 */
export function prepareMap(site: Site): void {
  const targets = site.routes.map(({ atlasTarget }) => atlasTarget);
  const shared = targets.filter((target, index) => targets.indexOf(target) !== index);
  for (const target of new Set(shared)) placesOf(site, target);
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
