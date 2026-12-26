// For a table without a monthly series, bind one row, one column and the
// register edition. The public dataset alone supplies each cell and citation.
import type { Context } from './contract.ts';
import { rowsOf } from './intents/reconciliation/reply.ts';
import { respond } from './respond/index.ts';
import { linkToRecord } from './respond/links.ts';
import { noQuery, noReading, prose } from './respond/blocks.ts';
import { formatPeriod } from '../shared/periods.ts';

const titles: Record<string, string> = {
  'petroleum mining leases': 'PML',
  'petroleum prospecting licences': 'PPL',
  'oil mining leases': 'OML',
  'oil prospecting licences': 'OPL',
  'petroleum exploration licences': 'PEL',
};
const names: Record<string, string> = {
  'joint venture': 'joint-venture',
  'joint ventures': 'joint-venture',
  'production sharing': 'production-sharing',
  'sole risk': 'sole-risk',
  'continental shelf': 'shelf',
  onshore: 'onshore',
  'deep offshore': 'deep',
};
export function tableLookup(q: string, ctx: Context) {
  const cell = (id: string, field: string, match: string, column: string, scope: string) => {
    const table = ctx.data.tables.find((t) => t.id === id);
    if (!table) return;
    const rows = rowsOf(id, ctx).filter((row) => String(row[field]) === match);
    const col = table.columns.find((c) => c.id === column);
    const value = rows[0]?.[column];
    if (!col || rows.length !== 1 || typeof value !== 'number' || !Number.isFinite(value)) return;
    const unit = col.unit ? ' ' + col.unit : '';
    const label = match + ' · ' + col.label;
    const link = linkToRecord('table', id, ctx);
    const date = table.asOf ? ' · ' + table.asOf : '';
    return respond(
      {
        kind: 'answer',
        title: label + date + ': ' + value + unit,
        reading: table.title + date + '.',
        query: { ...noQuery, intent: 'content', operation: 'describe', entities: ['table/' + id] },
        blocks: [
          {
            type: 'stat',
            label,
            value,
            unit: col.unit ?? (column === 'flares' ? 'flares' : 'titles'),
            ...(table.asOf || field === 'year' ? { period: table.asOf ?? match } : {}),
          },
          prose('Coverage', scope),
          prose('Method', table.method ?? table.description),
        ],
        cites: [{ source: table.source, locator: label + date }],
        links: link ? [link] : [],
      },
      noReading,
      ctx,
    );
  };
  if (/\bsatellites?\b/.test(q) && /\b(?:flare|flares|flared|flaring)\b/.test(q)) {
    const year = /\b(?:19|20)\d{2}\b/.exec(q)?.[0];
    if (!year) return;
    const count = /\b(?:how many|count of|number of) (?:nigerian |gas )?flares\b/.test(q);
    const stripped = q
      .replace(year, '')
      .replace(/\b(?:world bank|in billion cubic met(?:res|ers)|bcm)\b/g, ' ')
      .trim();
    if (count && /\b(?:bcm|billion)\b/.test(q)) return;
    if (
      !stripped
        .split(/\s+/)
        .every((word) =>
          /^(?:a|for|in|of|by|per|how|much|many|did|was|what|is|on|the|do|does|sites|estimate|estimated|estimates|list|listed|appear|detect|detected|seen|show|suggest|made|satellites?|nigeria|nigerian|gas|total|volume|amount|number|count|flares?|flaring|flared|recorded|record|to|according|were|there|report|reported)$/.test(
            word,
          ),
        )
    )
      return;
    if (!count && !/\b(?:flared|flaring)\b/.test(q)) return;
    return cell(
      'flaring-satellite',
      'year',
      year,
      count ? 'flares' : 'total',
      'World Bank satellite observations for Nigeria. Counts include every listed flare. Satellite volume estimates measure heat and can differ from production reports.',
    );
  }
  if (!/\b(?:licences?|leases?|titles|pmls?|omls?|ppls?|opls?|pels?)\b/.test(q)) return;
  const asOf = ctx.data.tables.find((t) => t.id === 'licence-counts')?.asOf;
  if (!asOf) return;
  const month = formatPeriod(asOf.slice(0, 7)).toLowerCase();
  const scoped = q
    .replace(
      new RegExp(
        '\\b(?:in|from|according to|as of|on|per) (?:the )?(?:' +
          Number(asOf.slice(-2)) +
          ' )?' +
          month +
          '(?: (?:nuprc )?(?:concession (?:situation )?report|register|licence register))?\\b',
      ),
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ (?:are|were)$/, '');
  const expiry =
    /^(?:how many|number of) (?:titles|licences and leases) (?:expire in|carry a|have a|show a) (\d{4})(?: expiry date)?$/.exec(
      scoped,
    );
  if (expiry && ctx.data.tables.find((t) => t.id === 'licences-by-expiry')?.asOf === asOf)
    return cell(
      'licences-by-expiry',
      'expires',
      expiry[1]!,
      'licences',
      'The year is the printed expiry date. It does not establish whether an extension was granted.',
    );
  const parsed =
    /^(?:how many|number of) (.+?) (?:were|are|were on|are on|are in|were in|on|in|under) (?:the |a )?(joint ventures?|production sharing|sole risk|continental shelf|onshore|deep offshore)(?: contracts?)?$/.exec(
      scoped,
    );
  if (!parsed) return;
  const name = parsed[1]!,
    col = names[parsed[2]!]!;
  const kind =
    titles[name] ??
    (/^(?:ppl|pml|pel|oml|opl)s?$/.test(name) ? name.slice(0, 3).toUpperCase() : undefined);
  const id = ['onshore', 'shelf', 'deep'].includes(col) ? 'licence-counts' : 'licences-by-contract';
  if (ctx.data.tables.find((t) => t.id === id)?.asOf !== asOf) return;
  const matches = rowsOf(id, ctx).filter(
    (r) =>
      typeof r.type === 'string' &&
      (kind
        ? r.type.endsWith('(' + kind + ')')
        : name === 'mining leases' && r.type.startsWith('Mining leases (')),
  );
  if (matches.length === 1)
    return cell(
      id,
      'type',
      String(matches[0]!.type),
      col,
      'NUPRC concession register as at ' +
        asOf +
        '. These counts are specific to the selected licence category.',
    );
}
