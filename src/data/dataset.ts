// Turns the records in data/ into what the worker serves and what the assistant reads.
import type {
  Asset as PublicAsset,
  BusinessRoute,
  Dataset,
  Metric,
  SiteData,
  Source as PublicSource,
} from '../shared/types.ts';
import type { Asset, Data, Route, Series, Source, Term } from './schema.ts';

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
    series: inOrder(data.series),
    layers: data.layers.toSorted((a, b) => a.order - b.order),
    routes: cheapestFirst(data.routes),
  };
}

const cheapestFirst = (routes: readonly Route[]) =>
  routes.toSorted((a, b) => a.startup.low - b.startup.low);

// ---------- /data/public.json ----------
// The shape the page and the first assistant read. It goes when both read SiteData.

/** These come first, in this order. The first assistant answers with the first match it finds. */
const firstRecords = {
  sources: ['oil', 'gas', 'oil-october', 'mpr', 'nuprc', 'nmdpra', 'neiti', 'nbs', 'nnpc', 'gis'],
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
};

/** This source had another id before ids became lower-case words with hyphens. */
const publicSourceId = (id: string) => (id === 'oil-october' ? 'oilOctober' : id);

function firstThenRest<Item extends { id: string }>(items: readonly Item[], ids: string[]): Item[] {
  const known = new Map(items.map((item) => [item.id, item]));
  return [
    ...ids.flatMap((id) => known.get(id) ?? []),
    ...items.filter((item) => !ids.includes(item.id)),
  ];
}

export function publicDataset(data: Data): Dataset {
  const { site, boundary } = data;
  const stateNames = new Map(data.states.map((state) => [state.id, state.boundaryName]));
  const releaseSources = new Map(data.releases.map((release) => [release.id, release.source]));

  const metrics = inOrder(data.series).map((series) => [
    series.id,
    publicMetric(series, releaseSources),
  ]);
  // The Sources page leaves out guidance that nothing but a business route uses.
  const guidance = new Set(data.routes.flatMap((route) => route.sources));
  const cited = new Set([
    boundary.source,
    ...data.series.map((series) => series.source),
    ...releaseSources.values(),
    ...data.glossary.flatMap((term) => term.sources),
  ]);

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
        .filter(({ id }) => !guidance.has(id) || cited.has(id))
        .map((source) => [publicSourceId(source.id), publicSource(source)]),
    ),
    founders: {
      estimate_as_of: earliest(
        data.routes.map((route) => route.reviewedOn),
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
      routes: cheapestFirst(data.routes).map(publicRoute),
    },
    gis: {
      checkedOn: earliest(
        data.assets.map((asset) => asset.lastVerified),
        site.checkedOn,
      ),
      boundary: without(boundary, 'source'),
      coverage: site.notes.mapCoverage,
      layers: data.layers
        .toSorted((a, b) => a.order - b.order)
        .map((layer) => without(layer, 'order')),
      assets: firstThenRest(data.assets, firstRecords.assets).map((asset) =>
        publicAsset(asset, stateNames),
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

const publicTerm = ({ term, aliases, definition, sources }: Term) => ({
  term,
  keywords: aliases,
  definition,
  sources: sources.map(publicSourceId),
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
  reuse: source.terms.statement,
  frequency: source.frequency ?? 'Not stated',
});

function publicRoute(route: Route): BusinessRoute {
  const step = (id: string) => route.steps.find((item) => item.id === id)?.text ?? '';
  return {
    id: route.id,
    name: route.name,
    capital: route.tier,
    promise: route.promise,
    startup_ngn: [route.startup.low, route.startup.high],
    working_capital_ngn: [route.workingCapital.low, route.workingCapital.high],
    startup_items_m_ngn: route.costs.map(({ label, low, high }) => [label, low / 1e6, high / 1e6]),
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
    atlas_target: route.atlasTarget,
  };
}

const precisionLabels: Record<Asset['precision'], string> = {
  site: 'Site',
  locality: 'Approximate locality',
  region: 'Approximate region',
  corridor: 'Schematic corridor',
};

function publicAsset(asset: Asset, stateNames: Map<string, string>): PublicAsset {
  // The schema asks for at least one entry.
  const [main, ...others] = asset.evidence as [Asset['evidence'][number], ...Asset['evidence']];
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
    sourcePeriod: main.period,
    sourceDate: main.date,
    sourceName: main.name,
    url: main.url,
    ...(others.length
      ? {
          sourceLinks: others.map(({ name, url, supports }) => ({
            sourceName: name,
            url,
            supports,
          })),
        }
      : {}),
  };
}
