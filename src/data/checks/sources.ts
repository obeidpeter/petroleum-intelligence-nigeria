// What may be taken from each source, and whether the sources agree with each other.
import { formatDate } from '../../shared/format.ts';
import type { SiteData } from '../../shared/types.ts';
import type { Source } from '../schema.ts';
import { fileOf, groupBy, type Folder, type Parsed, type Report } from './shared.ts';
import { findSingles } from './single.ts';

type Policy = Source['terms']['policy'];
/** The records in data/, or what the worker gets of them: that has no notes on the terms. */
type Records = Omit<Parsed, 'sources'> & Pick<SiteData, 'sources'>;

/** Terms that let rows be shown. Without such terms a source gives aggregates, or no figures. */
const permission: Source['terms']['status'][] = ['open-licence', 'stated'];

/** Figures may only come from sources whose terms allow them. */
export function checkTerms(data: Records, report: Report) {
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  const allow = (
    policies: Policy[],
    what: string,
    id: string | undefined,
    file: string,
    field: string,
  ) => {
    const policy = sources.get(id ?? '')?.terms.policy;
    if (policy && !policies.includes(policy))
      report(
        file,
        field,
        `the terms policy of "${id}" is "${policy}", which does not allow ${what}`,
      );
  };
  const allowFigures = (id: string | undefined, file: string, field: string) =>
    allow(['publish', 'aggregates'], 'figures', id, file, field);
  const allowRows = (id: string | undefined, file: string, field: string) =>
    allow(['publish'], 'single rows', id, file, field);

  for (const source of data.sources) {
    const { policy, status, statement = '' } = source.terms;
    if (policy === 'publish' && !permission.includes(status))
      report(
        fileOf('sources', source),
        'terms.policy',
        `"publish" needs an open licence or a stated permission, not the status "${status}"`,
      );
    if (policy !== 'link' && (status === 'restricted' || status === 'not-applicable'))
      report(
        fileOf('sources', source),
        'terms.policy',
        `the status "${status}" allows "link" only`,
      );
    if (status === 'stated' && /\bpages read\b/i.test(statement))
      report(
        fileOf('sources', source),
        'terms.statement',
        'readers see this text; keep the publisher’s words and leave out the list of pages read',
      );
  }

  // Fee tables hold only the rows that a page needs. Every grain a series may have is an aggregate.
  for (const folder of ['releases', 'series', 'tables', 'fees'] as const satisfies Folder[])
    for (const record of data[folder])
      allowFigures(record.source, fileOf(folder, record), 'source');
  for (const series of data.series)
    series.annual?.forEach(({ source }, index) =>
      allowFigures(source, fileOf('series', series), `annual[${index}].source`),
    );
  for (const block of data.blocks) allowRows(block.source, fileOf('blocks', block), 'source');
  for (const [index, { source }] of (data.ground?.madeFrom ?? []).entries())
    allowRows(source, 'geo/ground.json', `madeFrom[${index}].source`);
  for (const route of data.routes)
    route.costs.forEach(({ source, basis }, index) => {
      if (basis !== 'quote')
        allowFigures(source, fileOf('routes', route), `costs[${index}].source`);
    });
  for (const { id, capacity, location } of data.assets) {
    const file = fileOf('assets', { id });
    allowFigures(capacity?.source, file, 'capacity.source');
    if (sources.get(capacity?.source ?? '')?.kind === 'statistics')
      report(
        file,
        'capacity.source',
        `"${capacity?.source}" is a table of statistics; take the capacity from a page of the operator`,
      );
    if (location.method === 'open-data-point') allowRows(location.source, file, 'location.source');
  }

  checkSingles(data, sources, report);
}

/** A column of texts with one of these words holds one row per place, company or incident. */
const singleRows =
  /\b(state|terminal|stream|licen[cs]e|licen[cs]ee|lease|block|field|well|facilit|plant|refiner|depot|station|compan|operator|partner|incident|spill)(s|y|ies)?\b/i;
/** Unless it groups them: "Licence type", "Cause of the spill". */
const grouping =
  /\b(type|kind|category|class|group|size|status|stage|cause|terrain|basin|zone)s?\b/i;

/**
 * Terms with the policy "aggregates" allow totals, averages and shares, but no series and no row
 * for one place, licence or company. A company that data/ does not name has to be found by eye.
 */
function checkSingles(
  data: Records,
  sources: ReadonlyMap<string, SiteData['sources'][number]>,
  report: Report,
) {
  const isStrict = (id: string | undefined) => sources.get(id ?? '')?.terms.policy === 'aggregates';
  const strictReleases = new Set(
    data.releases.filter(({ source }) => isStrict(source)).map(({ id }) => id),
  );
  const singleIn = findSingles(data);
  const refuse = (file: string, field: string, what: string) =>
    report(
      file,
      field,
      `${what}, which the terms policy "aggregates" of the source does not allow`,
    );
  const checkTexts = (file: string, texts: Record<string, string | undefined>) => {
    for (const [field, text = ''] of Object.entries(texts)) {
      const single = singleIn(text);
      if (single === undefined) continue;
      const which = single === text ? '' : ` ("${single}")`;
      refuse(file, field, `"${text}" names a single state, asset, licence or company${which}`);
    }
  };
  const inOrder = (field: string, texts: readonly string[]) =>
    Object.fromEntries(texts.map((text, index) => [`${field}[${index}]`, text]));

  for (const series of data.series) {
    const { id, name, shortName, aliases, source, observations } = series;
    if (isStrict(source) || observations.some(({ release }) => strictReleases.has(release ?? '')))
      checkTexts(fileOf('series', series), { id, name, shortName, ...inOrder('aliases', aliases) });
  }
  for (const table of data.tables) {
    const { id, title, shortTitle, aliases, columns, rows, source, release } = table;
    const files = [
      ...[release, ...(table.rowReleases ?? [])],
      ...columns.flatMap(({ releases = [] }) => releases),
    ];
    const beside = data.series.filter((series) =>
      columns.some((item) => item.series === series.id),
    );
    const isAnyStrict = [source, ...beside.map((series) => series.source)].some(isStrict);
    if (!isAnyStrict && !files.some((item) => strictReleases.has(item))) continue;
    const file = fileOf('tables', table);
    checkTexts(file, { id, title, shortTitle, ...inOrder('aliases', aliases) });
    columns.forEach(({ label, type }, index) => {
      const field = `columns[${index}].label`;
      checkTexts(file, { [field]: label });
      if ((index === 0 || type === 'text') && singleRows.test(label) && !grouping.test(label))
        refuse(file, field, `"${label}" means one row for each`);
    });
    rows.forEach((row, index) =>
      row.forEach((cell, column) => {
        if (typeof cell === 'string') checkTexts(file, { [`rows[${index}][${column}]`]: cell });
      }),
    );
  }
}

/** One id for each publisher and for each address, and one date in both forms. */
export function checkSources({ sources }: Parsed, report: Report) {
  for (const source of sources) {
    const { published, publishedOn } = source;
    const isDay = /^\d{1,2} \p{Lu}\p{Ll}+ \d{4}$/u.test(published);
    const [day] = publishedOn ? [formatDate(publishedOn)] : [];
    if (day ? !published.startsWith(day) : isDay)
      report(
        fileOf('sources', source),
        'published',
        day ? `starts with another day than publishedOn, ${day}` : 'is a day; add publishedOn',
      );
  }

  const byAddress = groupBy(sources, ({ url }) => addressKey(url));
  for (const same of byAddress.values())
    for (const source of same) {
      const others = same.filter((other) => other !== source).map(({ id }) => `"${id}"`);
      if (others.length)
        report(
          fileOf('sources', source),
          'url',
          `is also the address of ${others.join(' and ')}; keep one of them`,
        );
    }

  for (const [publisherId, all] of groupBy(sources, (source) => source.publisherId)) {
    const byName = groupBy(all, ({ publisher }) => publisher);
    // The name that most sources use is taken to be the right one.
    const [name] = [...byName].reduce((a, b) => (b[1].length > a[1].length ? b : a));
    for (const source of all)
      if (source.publisher !== name)
        report(
          fileOf('sources', source),
          'publisher',
          `"${publisherId}" is "${name}" in another source, not "${source.publisher}"`,
        );
  }
}

/** The same for two spellings of one address: with or without "www.", a last slash or a fragment. */
function addressKey(address: string): string {
  const { host, pathname, search } = new URL(address);
  return host.replace(/^www\./, '') + pathname.replace(/\/$/, '') + search;
}
