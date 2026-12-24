// Turns the records in data/ into what the worker serves and what the assistant reads.
import { costRange, isInTotal, type NairaRange } from '../shared/costs.ts';
import { mapTargets } from '../shared/links.ts';
import { describeTerms } from '../shared/terms.ts';
import type {
  Asset as PublicAsset,
  BusinessRoute,
  Dataset,
  Metric,
  SiteData,
  Source as PublicSource,
  SourceTerms,
} from '../shared/types.ts';
import type { Asset, Data, FeeTable, Layer, Route, Series, Source, Term } from './schema.ts';

const without = <Item extends object, Key extends keyof Item>(item: Item, key: Key) =>
  Object.fromEntries(Object.entries(item).filter(([name]) => name !== key)) as Omit<Item, Key>;
/** Records come in order of id, and sorting keeps that order where the numbers are equal. */
const inOrder = (series: readonly Series[]) =>
  series.toSorted((a, b) => a.display.order - b.display.order);
const earliest = (dates: string[], otherwise: string) => dates.toSorted()[0] ?? otherwise;

/** Every record with its own type, in the order to show it. This is for the new assistant. */
export function siteData(data: Data): SiteData {
  return {
    ...without(data, 'boundaries'),
    sources: data.sources.map((source) => ({ ...source, terms: forReaders(source.terms) })),
    series: inOrder(data.series),
    layers: data.layers.toSorted((a, b) => a.order - b.order),
    routes: cheapestFirst(data.routes).map((route) => ({
      ...route,
      permits: route.permits.toSorted((a, b) => a.order - b.order),
    })),
    guide: data.guide.toSorted((a, b) => a.order - b.order),
    // The id starts with the date, so the newest change comes first.
    changes: data.changes.toReversed(),
  };
}

/** Without the note of whoever read the terms. Only words of the publisher itself are for readers. */
const forReaders = (terms: Source['terms']): SourceTerms =>
  terms.status === 'stated'
    ? { ...terms, status: terms.status }
    : { ...without(terms, 'statement'), status: terms.status };

/** The routes without a total come last. */
const cheapestFirst = <Item extends Route>(routes: readonly Item[]): Item[] =>
  routes.toSorted((a, b) => {
    const [x, y] = [a.startup?.low ?? Infinity, b.startup?.low ?? Infinity];
    return x === y ? 0 : x - y;
  });

// ---------- /data/public.json ----------
// The shape that the first assistant reads. It goes with that assistant.

/**
 * The records and the first month that /data/public.json holds, whatever else data/ has. The first
 * assistant answers with the first match it finds, so the order counts as well.
 */
const firstRecords = {
  month: '2026-01',
  series: ['combined', 'crude', 'domestic', 'gas'],
  routes: ['gas-logistics-software', 'oilfield-equipment-maintenance', 'lpg-distribution'],
  sources: ['oil', 'gas', 'oil-october', 'mpr', 'nuprc', 'nmdpra', 'neiti', 'nnpc', 'gis'],
  assets: ['bonga', 'akk', 'ob3', 'anoh', 'ahl', 'bonny', 'dangote', 'port-harcourt'],
  glossary: [
    'condensate',
    'mmscf',
    'gas-flaring',
    'upstream',
    'midstream',
    'downstream',
    'lpg-lng',
  ],
  layers: ['field', 'pipeline', 'processing', 'terminal', 'refinery'],
};

/** This map tells the layers apart by colour alone, so terminals keep the colour they had. */
const publicColours: Record<string, string> = { terminal: '#a16a28' };

/** This source had another id before ids became lower-case words with hyphens. */
const publicSourceId = (id: string) => (id === 'oil-october' ? 'oilOctober' : id);

function firstThenRest<Item extends { id: string }>(items: readonly Item[], ids: string[]): Item[] {
  const known = new Map(items.map((item) => [item.id, item]));
  return [
    ...ids.flatMap((id) => known.get(id) ?? []),
    ...items.filter((item) => !ids.includes(item.id)),
  ];
}

/** What the worker serves at /data/public.json. */
export const publicDataset = (data: Data): Dataset => toPublicShape(keepFirstRecords(data));

function keepFirstRecords(data: Data): Data {
  const keep = <Item extends { id: string }>(items: readonly Item[], ids: readonly string[]) =>
    items.filter((item) => ids.includes(item.id));
  const releaseSources = new Map(data.releases.map(({ id, source }) => [id, source]));
  const series = keep(data.series, firstRecords.series).map((item) => {
    const observations = item.observations.filter(({ period }) => period >= firstRecords.month);
    // The source of a series can cover all its years. The months that are left may have their own.
    const sources = new Set(
      observations.flatMap(({ release }) => releaseSources.get(release ?? '') ?? []),
    );
    const [source = item.source] = sources.size === 1 ? sources : [];
    return { ...item, source, observations };
  });
  const releases = series.flatMap(({ observations }) =>
    observations.flatMap(({ release }) => release ?? []),
  );
  return {
    ...data,
    series,
    releases: keep(data.releases, releases),
    assets: keep(data.assets, firstRecords.assets),
    routes: keep(data.routes, firstRecords.routes),
    glossary: keep(data.glossary, firstRecords.glossary),
    site: {
      ...data.site,
      listedSources: data.site.listedSources.filter((id) => firstRecords.sources.includes(id)),
    },
  };
}

/** The old shape of every record. The tests use it with made-up data. */
export function toPublicShape(data: Data): Dataset {
  const { site, boundary } = data;
  const stateNames = new Map(data.states.map((state) => [state.id, state.boundaryName]));
  const releaseSources = new Map(data.releases.map((release) => [release.id, release.source]));

  const metrics = inOrder(data.series).map((series) => [
    series.id,
    publicMetric(series, releaseSources),
  ]);
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  // The page shows a total for every route.
  const routes = cheapestFirst(data.routes.filter(hasTotals));
  const guidance = new Set(routes.flatMap((route) => route.sources));
  // The Sources page is about figures and definitions. Guidance is listed with its route, and the
  // evidence for a map record with that record.
  const listed = new Set([
    boundary.source,
    ...data.series.map((series) => series.source),
    ...releaseSources.values(),
    ...data.glossary.flatMap(({ cites }) => cites.map((cite) => cite.source)),
    ...site.listedSources,
  ]);
  const layersInUse = new Set(data.assets.map((asset) => asset.layer));

  return {
    checkedOn: site.checkedOn,
    metrics: Object.fromEntries(metrics) as Dataset['metrics'],
    stateNames: [
      ...new Set(
        data.states.flatMap((state) => [state.name, state.boundaryName, ...state.aliases]),
      ),
    ].sort(),
    glossary: firstThenRest(data.glossary, firstRecords.glossary).map(publicTerm),
    reconciliation: site.notes.reconciliation,
    sources: Object.fromEntries(
      firstThenRest(data.sources, firstRecords.sources)
        .filter(({ id }) => listed.has(id))
        .map((source) => [publicSourceId(source.id), publicSource(source)]),
    ),
    founders: {
      estimate_as_of: earliest(
        routes.map((route) => route.reviewedOn),
        site.checkedOn,
      ),
      estimate_method: site.notes.routeEstimates,
      sources: Object.fromEntries(
        data.sources
          .filter((source) => guidance.has(source.id))
          .map(({ id, title, url, published, coverage, geography, gaps }) => [
            publicSourceId(id),
            { title, url, date: published, coverage: coverage ?? geography ?? '', caveat: gaps },
          ]),
      ),
      routes: routes.map((route) => publicRoute(route, data.fees)),
    },
    gis: {
      checkedOn: earliest(
        data.assets.map((asset) => asset.lastVerified),
        site.checkedOn,
      ),
      boundary: without(boundary, 'source'),
      coverage: site.notes.mapCoverage,
      layers: firstThenRest(data.layers, firstRecords.layers)
        .filter((layer) => layersInUse.has(layer.id))
        .map(publicLayer),
      assets: firstThenRest(data.assets, firstRecords.assets).map((asset) =>
        publicAsset(asset, stateNames, sources),
      ),
    },
  };
}

function publicMetric(series: Series, releaseSources: Map<string, string>): Metric {
  return {
    name: series.name,
    unit: series.unit,
    source: publicSourceId(series.source),
    description: series.description,
    geography: series.geography === 'NG' ? 'Nigeria' : series.geography,
    rows: series.observations.map(({ period, value, status, release, revisionNote }) => {
      const source = releaseSources.get(release ?? '');
      return {
        period,
        value,
        status: status === 'not_yet_published' ? 'missing' : status,
        ...(source && source !== series.source ? { source: publicSourceId(source) } : {}),
        ...(revisionNote ? { revisionNote } : {}),
      };
    }),
  };
}

const publicTerm = ({ term, aliases, definition, cites }: Term) => ({
  term,
  keywords: aliases,
  definition,
  sources: [...new Set(cites.map((cite) => publicSourceId(cite.source)))],
});

const publicSource = (source: Source): PublicSource => ({
  title: source.title,
  publisher: source.publisher,
  url: source.url,
  ...(source.catalogue ? { catalogue: source.catalogue } : {}),
  published: source.published,
  period: source.period ?? 'Not stated',
  geography: source.geography ?? 'Not stated',
  units: source.units ?? 'Not stated',
  method: source.method ?? 'Not stated',
  gaps: source.gaps,
  reuse: describeTerms(source.terms),
  frequency: source.frequency ?? 'Not stated',
});

type RouteWithTotals = Route &
  Required<Pick<Route, 'startup' | 'workingCapital' | 'workingCapitalBasis'>>;

const hasTotals = (route: Route): route is RouteWithTotals => route.startup !== undefined;

function publicRoute(route: RouteWithTotals, fees: readonly FeeTable[]): BusinessRoute {
  const step = (id: string) => route.steps.find((item) => item.id === id)?.text ?? '';
  return {
    id: route.id,
    name: route.name,
    capital: route.tier,
    promise: route.promise,
    startup_ngn: [route.startup.low, route.startup.high],
    working_capital_ngn: [route.workingCapital.low, route.workingCapital.high],
    startup_items_m_ngn: route.costs.filter(isInTotal).map((cost) => {
      // A route has totals only when every cost in them has an amount.
      const { low, high } = costRange(cost, fees) as NairaRange;
      return [cost.label, low / 1e6, high / 1e6];
    }),
    working_capital_basis: route.workingCapitalBasis,
    target_customers: step('customers'),
    equipment_and_partners: step('equipment'),
    regulation: step('permits'),
    safety: step('safety'),
    validation: step('validation'),
    launch: step('launch'),
    first_customer: step('first-customer'),
    intelligence_link: step('intelligence'),
    source_ids: route.sources.map(publicSourceId),
    cost_basis_note: route.costNote,
    // The older format has room for one.
    atlas_target: mapTargets(route)[0] ?? 'all',
  };
}

const precisionLabels: Record<Asset['precision'], string> = {
  site: 'Site',
  locality: 'Approximate locality',
  region: 'Approximate region',
  corridor: 'Schematic corridor',
};

/** Without the shape, because this map draws every pin as a circle. */
function publicLayer({ id, label, singular, colour }: Layer) {
  return { id, label, singular, colour: publicColours[id] ?? colour };
}

function publicAsset(
  asset: Asset,
  stateNames: Map<string, string>,
  sources: Map<string, Source>,
): PublicAsset {
  const evidence = asset.evidence.flatMap((entry) => {
    const source = sources.get(entry.source);
    return source ? { ...entry, source } : [];
  });
  // The schema asks for at least one entry.
  const [main, ...others] = evidence as [(typeof evidence)[0], ...typeof evidence];
  return {
    id: asset.id,
    name: asset.name,
    layer: asset.layer,
    sector: asset.sector,
    geography: asset.geography,
    states: asset.states.map((id) => stateNames.get(id) ?? id),
    precision: precisionLabels[asset.precision],
    point: asset.point,
    ...(asset.route ? { route: asset.route } : {}),
    description: asset.description,
    sourcePeriod: main.source.period ?? main.source.published,
    sourceDate: main.date ?? main.source.publishedOn ?? null,
    sourceName: main.source.publisher,
    url: main.source.url,
    ...(others.length
      ? {
          sourceLinks: others.map(({ source, supports }) => ({
            sourceName: source.publisher,
            url: source.url,
            supports,
          })),
        }
      : {}),
  };
}
