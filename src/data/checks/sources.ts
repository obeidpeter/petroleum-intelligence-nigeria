// What may be taken from each source, and whether the sources agree with each other.
import type { Source, Table } from '../schema.ts';
import { fileOf, groupBy, type Folder, type Parsed, type Report } from './shared.ts';

type Policy = Source['terms']['policy'];

/** Terms that let rows be shown. Without such terms a source gives aggregates, or no figures. */
const permission: Source['terms']['status'][] = ['open-licence', 'stated'];

/** Figures may only come from sources whose terms allow them. */
export function checkTerms(data: Parsed, report: Report) {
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
    const { policy, status, statement } = source.terms;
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
  for (const block of data.blocks) allowRows(block.source, fileOf('blocks', block), 'source');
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

  const names = [data.states, data.assets, data.blocks].flatMap((records) =>
    records.flatMap((record) => [
      record.name,
      ...('aliases' in record ? record.aliases : []),
      ...('boundaryName' in record ? [record.boundaryName] : []),
    ]),
  );
  const single = new Set(names.map((name) => name.toLowerCase()));
  for (const table of data.tables)
    if (sources.get(table.source)?.terms.policy === 'aggregates')
      checkAggregates(table, single, report);
}

/** A first column with one of these names holds one row per place, company or incident. */
const singleRows =
  /^(state|terminal|(crude )?stream|licen[cs]e|licen[cs]ee|lease|block|field|well|facility|plant|refinery|depot|station|company|operator|partner|incident|spill)( name)?$/i;
/** The number of a licence or lease, such as "OML 118". */
const licenceNumber = /^(OML|OPL|PML|PPL|PEL|PDL)\s*-?\d/i;

/** The terms of the source allow totals, averages and shares, but no row for one place or firm. */
function checkAggregates(table: Table, single: Set<string>, report: Report) {
  const file = fileOf('tables', table);
  const refuse = (field: string, what: string) =>
    report(
      file,
      field,
      `${what}, which the terms policy "aggregates" of the source does not allow`,
    );
  const first = table.columns[0];
  if (first && singleRows.test(first.label))
    refuse('columns[0].label', `"${first.label}" means one row for each`);
  table.columns.forEach(({ label }, index) => {
    if (single.has(label.toLowerCase()))
      refuse(`columns[${index}].label`, `"${label}" is a single state, asset or block`);
  });
  table.rows.forEach((row, index) =>
    row.forEach((cell, column) => {
      if (typeof cell !== 'string') return;
      if (single.has(cell.toLowerCase()) || licenceNumber.test(cell))
        refuse(`rows[${index}][${column}]`, `"${cell}" is a single state, asset, block or licence`);
    }),
  );
}

/** One id for each publisher and for each address. */
export function checkSources({ sources }: Parsed, report: Report) {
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
