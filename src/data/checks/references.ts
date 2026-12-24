// Which record names which. Every id must lead to a record, and nothing may be left unused.
import { findFee } from '../../shared/costs.ts';
import { gasLayers, kindsOn, mapTargets, parseSiteLink } from '../../shared/links.ts';
import { checkUnique, fileOf, type Ids, type Kind, type Parsed, type Report } from './shared.ts';

const words: Record<Kind, string> = {
  sources: 'source',
  releases: 'release',
  series: 'series',
  assets: 'asset',
  routes: 'business route',
  fees: 'fee table',
  glossary: 'glossary term',
  guide: 'guide section',
  calendar: 'event',
  blocks: 'block',
  topics: 'topic',
  tables: 'table',
  balances: 'balance',
  changes: 'change',
  states: 'state',
  layers: 'layer',
};

/** Views of the map that a business route may name besides an asset or a layer. */
export const mapViews = ['all', 'gas'];

interface Place {
  file: string;
  field: string;
}
interface References {
  records: (Place & { kind: Kind; id: string })[];
  feeRows: (Place & { table: string; row: string })[];
  /** Links to pages of this site. */
  links: (Place & { to: string })[];
}

type Cited = { cites: readonly { source: string }[] };

export function findReferences(data: Parsed): References {
  const found: References = { records: [], feeRows: [], links: [] };

  /** Collects what one file refers to. An id that is left out is skipped. */
  const from = (file: string) => {
    const refer = (kind: Kind, id: string | undefined, field: string) => {
      if (id !== undefined) found.records.push({ kind, id, file, field });
    };
    return {
      refer,
      referToAll: (kind: Kind, ids: readonly string[] = [], field: string) =>
        ids.forEach((id, index) => refer(kind, id, `${field}[${index}]`)),
      cite: ({ cites }: Cited, before = '') =>
        cites.forEach(({ source }, index) =>
          refer('sources', source, `${before}cites[${index}].source`),
        ),
      referToFee: (fee: { table: string; row: string } | undefined, field: string) => {
        if (!fee) return;
        refer('fees', fee.table, `${field}.table`);
        found.feeRows.push({ table: fee.table, row: fee.row, file, field: `${field}.row` });
      },
      link: (to: string, field: string) => found.links.push({ to, file, field }),
    };
  };

  from('geo/boundary.json').refer('sources', data.boundary?.source, 'source');
  const ground = from('geo/ground.json');
  data.ground?.madeFrom.forEach(({ source }, index) =>
    ground.refer('sources', source, `madeFrom[${index}].source`),
  );
  data.ground?.states.forEach(({ id }, index) => ground.refer('states', id, `states[${index}].id`));
  const site = from('site.json');
  site.referToAll('sources', data.site?.listedSources, 'listedSources');
  site.referToAll('series', data.site?.awaitingRelease, 'awaitingRelease');
  for (const release of data.releases)
    from(fileOf('releases', release)).refer('sources', release.source, 'source');
  for (const series of data.series) {
    const { refer } = from(fileOf('series', series));
    refer('sources', series.source, 'source');
    refer('series', series.partOf, 'partOf');
    series.annual?.forEach(({ source }, index) =>
      refer('sources', source, `annual[${index}].source`),
    );
    for (const { period, release } of series.observations)
      refer('releases', release, `${period}, release`);
  }
  for (const table of data.tables) {
    const { refer, referToAll } = from(fileOf('tables', table));
    refer('sources', table.source, 'source');
    refer('releases', table.release, 'release');
    table.columns.forEach(({ series, releases }, index) => {
      refer('series', series, `columns[${index}].series`);
      referToAll('releases', releases, `columns[${index}].releases`);
    });
    referToAll('releases', table.rowReleases, 'rowReleases');
  }
  for (const balance of data.balances) {
    const { refer, referToAll } = from(fileOf('balances', balance));
    refer('series', balance.total, 'total');
    referToAll('series', balance.parts, 'parts');
  }
  for (const change of data.changes) {
    const { link } = from(fileOf('changes', change));
    change.links?.forEach((to, index) => link(to, `links[${index}]`));
  }
  for (const asset of data.assets) {
    const { refer, referToAll } = from(fileOf('assets', asset));
    refer('layers', asset.layer, 'layer');
    referToAll('states', asset.states, 'states');
    referToAll('assets', asset.related, 'related');
    refer('sources', asset.location.source, 'location.source');
    refer('sources', asset.capacity?.source, 'capacity.source');
    asset.evidence.forEach(({ source }, index) =>
      refer('sources', source, `evidence[${index}].source`),
    );
  }
  for (const route of data.routes) {
    const { refer, referToAll, referToFee, cite, link } = from(fileOf('routes', route));
    referToAll('sources', route.sources, 'sources');
    referToAll('calendar', route.dates, 'dates');
    route.costs.forEach(({ source, fee }, index) => {
      refer('sources', source, `costs[${index}].source`);
      referToFee(fee, `costs[${index}].fee`);
    });
    route.permits.forEach((permit, index) => {
      cite(permit, `permits[${index}].`);
      referToFee(permit.fee, `permits[${index}].fee`);
      permit.fees?.forEach((fee, at) => referToFee(fee, `permits[${index}].fees[${at}]`));
      referToAll('calendar', permit.dates, `permits[${index}].dates`);
      if (permit.link) link(permit.link, `permits[${index}].link`);
    });
    route.unconfirmed?.forEach((payment, index) => {
      cite(payment, `unconfirmed[${index}].`);
      link(payment.link, `unconfirmed[${index}].link`);
    });
  }
  for (const table of data.fees) {
    const { refer, referToFee } = from(fileOf('fees', table));
    refer('sources', table.source, 'source');
    table.rows.forEach(({ everyYear }, index) => {
      if (everyYear !== 'same-fee') referToFee(everyYear, `rows[${index}].everyYear`);
    });
  }
  for (const term of data.glossary) {
    const { referToAll, cite } = from(fileOf('glossary', term));
    cite(term);
    referToAll('glossary', term.related, 'related');
  }
  for (const section of data.guide) {
    const { cite, link, referToFee } = from(fileOf('guide', section));
    section.paragraphs.forEach((item, index) => cite(item, `paragraphs[${index}].`));
    section.fees?.forEach((fee, index) => referToFee(fee, `fees[${index}]`));
    section.related?.forEach((to, index) => link(to, `related[${index}]`));
  }
  for (const event of data.calendar) {
    const { cite, referToAll, referToFee } = from(fileOf('calendar', event));
    cite(event);
    referToAll('guide', event.guide, 'guide');
    event.fees?.forEach((fee, index) => referToFee(fee, `fees[${index}]`));
  }
  for (const block of data.blocks)
    from(fileOf('blocks', block)).refer('sources', block.source, 'source');
  for (const topic of data.topics) {
    const { link } = from(fileOf('topics', topic));
    topic.nearest.forEach(({ to }, index) => link(to, `nearest[${index}].to`));
  }
  return found;
}

export function checkReferences(data: Parsed, found: References, ids: Ids, report: Report) {
  for (const { kind, id, file, field } of found.records)
    if (!ids[kind].has(id)) report(file, field, `unknown ${words[kind]} "${id}"`);

  for (const { table, row, file, field } of found.feeRows)
    // A table that is absent or could not be read has been reported already.
    if (data.fees.some((item) => item.id === table) && !findFee(data.fees, { table, row }))
      report(file, field, `${table} has no row "${row}"`);

  for (const { to, file, field } of found.links) {
    const link = parseSiteLink(to);
    const { id } = link ?? {};
    if (link && id && !kindsOn(link.page).some((kind) => ids[kind].has(id)))
      report(
        file,
        field,
        `"${to}" leads nowhere: there is no ${kindsOn(link.page)
          .map((kind) => words[kind])
          .join(' or ')} "${id}"`,
      );
  }

  for (const asset of data.assets)
    if (ids.layers.has(asset.id) || mapViews.includes(asset.id))
      report(
        fileOf('assets', asset),
        'id',
        `"${asset.id}" already names a layer or view of the map`,
      );
  data.layers.forEach(({ id }, index) => {
    if (mapViews.includes(id))
      report('layers.json', `[${index}].id`, `"${id}" already names a view of the map`);
  });
  for (const route of data.routes) {
    const targets = mapTargets(route);
    const tell = (index: number, message: string) =>
      report(
        fileOf('routes', route),
        typeof route.atlasTarget === 'string' ? 'atlasTarget' : `atlasTarget[${index}]`,
        message,
      );
    targets.forEach((target, index) => {
      if (![ids.assets, ids.layers, new Set(mapViews)].some((set) => set.has(target)))
        tell(index, `"${target}" is not an asset, a layer, "all" or "gas"`);
    });
    checkUnique(targets, (index, id) => tell(index, `"${id}" is named twice`));
    // The pages count what stands in a layer, so a record of it would be counted twice.
    const whole = targets.flatMap((target) => (target === 'gas' ? gasLayers : target));
    targets.forEach((target, index) => {
      const layer = data.assets.find(({ id }) => id === target)?.layer;
      if (layer && (whole.includes(layer) || whole.includes('all')))
        tell(index, `"${target}" is in the layer "${layer}", which the list holds already`);
    });
  }
  for (const table of data.tables)
    if (ids.series.has(table.id))
      report(
        fileOf('tables', table),
        'id',
        `"${table.id}" already names a series; the catalogue holds both`,
      );
}

/** Reports the sources and the fee rows that no record refers to. */
export function checkUse(data: Parsed, { records, feeRows, links }: References, report: Report) {
  const cited = new Set(records.flatMap(({ kind, id }) => (kind === 'sources' ? id : [])));
  for (const { to } of links) {
    const link = parseSiteLink(to);
    if (link?.page === 'sources' && link.id) cited.add(link.id);
  }
  for (const source of data.sources)
    if (!cited.has(source.id)) report(fileOf('sources', source), '', 'no record cites this source');

  const used = new Set(feeRows.map(({ table, row }) => `${table}/${row}`));
  for (const table of data.fees)
    table.rows.forEach((row, index) => {
      if (!used.has(`${table.id}/${row.id}`))
        report(
          fileOf('fees', table),
          `rows[${index}]`,
          `no route, guide section or event refers to "${row.id}"`,
        );
    });
}
