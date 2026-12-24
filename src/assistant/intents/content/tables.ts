// The tables of data/tables/: how many licences there are, and what the World Bank saw from space.
// A table answers only for its own rows and columns, so every word has to be understood.
import type { Context, DraftBlock, TaggedQuestion } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { figure, listOf, lowerFirst, recordHeadline } from '../../respond/words.ts';
import { spansOf, wordsOf } from '../../taggers/span.ts';
import { formatDate } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';
import { confidence } from '../confidence.ts';

import { textBlock } from '../../respond/blocks.ts';
import { contentQuery, wholeQuestion, type Reply } from '../reply.ts';
import { isAsking } from '../text-words.ts';
import { terrainsIn } from './blocks.ts';

type Table = Entity.Table;
type Row = Table['rows'][number];

const tableOf = (id: string | undefined, { data }: Context) =>
  data.tables.find((table) => table.id === id);

export const tablesReply = (question: TaggedQuestion, context: Context): Reply | undefined =>
  licencesReply(question, context) ?? yearReply(question, context) ?? wholeTable(question, context);

const cellOf = ({ columns }: Table, row: Row, column: string) =>
  row[columns.findIndex(({ id }) => id === column)];

/** The answer, what belongs to it, and the notes of the table. */
function replyFrom(
  question: TaggedQuestion,
  table: Table,
  blocks: DraftBlock[],
  context: Context,
  {
    kind = 'answer',
    title = table.title,
  }: { kind?: 'answer' | 'not_covered'; title?: string } = {},
): Reply {
  return {
    score: confidence.certain,
    reason: `the table "${table.shortTitle}" has this row and column`,
    ...wholeQuestion(question),
    draft: {
      kind,
      title,
      reading: `${recordHeadline(table.title, 'table')}.`,
      query: contentQuery([`table/${table.id}`]),
      blocks: [
        ...blocks,
        ...(table.notes.length ? [textBlock('Notes', table.notes.join(' '))] : []),
      ],
      cites: [{ source: table.source }],
      links: [linkToRecord('table', table.id, context) ?? []].flat(),
    },
  };
}

// ---------- Licences ----------

/** Beside the words of asking. "Production" alone is missing: the register does not have it. */
const ofLicences =
  /^(register|waters?|oil|gas|petroleum|licences?|leases?|titles?|held|hold|types?|terrains?|exist|existing|remain|remaining|left|with|contracts?|mining|prospecting|exploration|area|areas)$/;
const contracts = [
  ['sole-risk', /\bsole risk\b/],
  ['joint-venture', /\b(joint ventures?|jvs?)\b/],
  ['production-sharing', /\b(production sharing|pscs?)\b/],
] as const;
const ofExpiry =
  /\b(have |has )?(no|without)( an?)? (expiry )?date|\bexpir\w+( date)?( in| by)?( the year)?( 20\d\d)?/;
const columnFor: Partial<Record<string, readonly [column: string, words: string]>> = {
  Onshore: ['onshore', 'onshore'],
  'Shallow water': ['shelf', 'on the continental shelf, in shallow water'],
  'Deep offshore': ['deep', 'in deep offshore'],
};

/** The letters in the name of a row: "Mining leases (PML and OML)". */
const lettersIn = (row: Row): string[] => String(row[0]).match(/\b[A-Z]{3}\b/g) ?? [];

/** The types that a question names, by their letters or by a term of the glossary that has them. */
function typesIn(question: TaggedQuestion, { data }: Context) {
  const words = wordsOf(question);
  const letters = new Set<string>();
  const at = new Set<number>();
  for (const { value, tokens } of spansOf(question, 'entity')) {
    if (value.kind !== 'term') continue;
    const own = value.ids
      .flatMap((id) => data.glossary.find((term) => term.id === id)?.aliases ?? [])
      .filter((name) => /^(PEL|PPL|PML|OPL|OML)$/.test(name));
    for (const name of own) letters.add(name);
    if (own.length) for (const index of tokens) at.add(index);
  }
  // Without "oil" or "petroleum" both kinds are meant, that of the Act and that of the law before.
  if (/(?<!petroleum |oil )mining lease/.test(words)) letters.add('PML').add('OML');
  if (/(?<!petroleum |oil )prospecting licence/.test(words)) letters.add('PPL').add('OPL');
  return { letters, at };
}

function licencesReply(question: TaggedQuestion, context: Context): Reply | undefined {
  const words = wordsOf(question);
  if (!/\b(how many|number of|count of|total)\b/.test(words)) return undefined;
  const { letters, at } = typesIn(question, context);
  const contract = contracts.find(([, name]) => name.test(words));
  const expiry = ofExpiry.exec(words)?.[0];
  if (!letters.size && !contract && !/\b(licences?|leases?|titles?)\b/.test(words))
    return undefined;
  const { terrains, words: terrainWords } = terrainsIn(question);
  // The words of the contract and of the date are taken out, and the rest has to be known.
  const others = `${words.replace(contract?.[1] ?? /$^/, '')} `
    .replace(expiry ?? /$^/, '')
    .split(' ');
  const known = new Set(
    question.tokens
      .filter(({ index }) => at.has(index) || terrainWords.includes(index))
      .map(({ text }) => text),
  );
  if (!others.every((word) => !word || isAsking(word) || ofLicences.test(word) || known.has(word)))
    return undefined;
  const columns = terrains.map((terrain) => columnFor[terrain]);
  // No table has two of these at once.
  if ([expiry && (letters.size || 1), contract && 1, columns.length].filter(Boolean).length > 1)
    return undefined;
  if (expiry) return letters.size ? undefined : expiryReply(question, expiry, context);

  const table = tableOf(contract ? 'licences-by-contract' : 'licence-counts', context);
  const all = table?.rows.at(-1);
  if (!table || !all || columns.includes(undefined)) return undefined;
  const asked = table.rows.filter((row) => lettersIn(row).some((name) => letters.has(name)));
  // Mining leases of both kinds are counted together there, so one kind alone has no count.
  if (contract && asked.flatMap(lettersIn).some((name) => !letters.has(name))) return undefined;
  const rows = asked.length ? asked : [all];
  const ids = contract ? [contract[0]] : columns.length ? columns.map((it) => it![0]) : ['all'];
  const valueOf = (row: Row, from: readonly string[] = ids) =>
    from.reduce((sum, id) => sum + Number(cellOf(table, row, id) ?? 0), 0);
  const total = (from?: readonly string[]) =>
    rows.reduce((sum, row) => sum + valueOf(row, from), 0);
  const name = (row: Row) => lowerFirst(String(row[0]));
  const what = asked.length ? listOf(asked.map(name)) : 'licences and leases for oil and gas';
  const how = contract
    ? ` are listed as ${lowerFirst(table.columns.find(({ id }) => id === contract[0])?.label ?? '')}`
    : columns.length
      ? ` ${listOf(columns.map((it) => it![1]))}`
      : '';
  // The register names no terrain for some exploration licences, so a zero would say too much.
  const parts = (asked.length === 1 ? [] : asked.length ? asked : table.rows.slice(0, -1)).filter(
    (row) => valueOf(row),
  );
  return replyFrom(
    question,
    table,
    [
      textBlock(
        'Answer',
        `${total()} ${what}${how}, in ${register(table)}.${contract ? ` That is of ${total(['all'])} in all.` : ''}`,
      ),
      ...(parts.length
        ? [textBlock('By type', `${listOf(parts.map((row) => `${valueOf(row)} ${name(row)}`))}.`)]
        : []),
      ...(contract && table.method ? [textBlock('How they are counted', table.method)] : []),
    ],
    context,
    { title: `${total()} ${what}${how}` },
  );
}

const register = ({ asOf }: Table) => `NUPRC’s register${asOf ? ` of ${formatDate(asOf)}` : ''}`;

function expiryReply(question: TaggedQuestion, asked: string, context: Context): Reply | undefined {
  const table = tableOf('licences-by-expiry', context);
  const year = Number(/20\d\d/.exec(asked)?.[0]);
  const row = table?.rows.find(([name]) => {
    const label = String(name);
    const [first = NaN, last = label.endsWith('or later') ? Infinity : first] = (
      label.match(/20\d\d/g) ?? []
    ).map(Number);
    return year
      ? year >= first && year <= last
      : label.startsWith(/\b(no|without)\b/.test(asked) ? 'No date' : 'Past') &&
          !asked.includes('expiring');
  });
  if (!table || !row) return undefined;
  const label = String(row[0]);
  const isGroup = / to |or later/.test(label);
  const when = !year
    ? label.startsWith('Past')
      ? 'are past the printed expiry date'
      : 'have no expiry date, because their conversion is in progress'
    : `have a printed expiry date ${label === String(year) ? `in ${label}` : `in the group “${label}”`}`;
  return replyFrom(
    question,
    table,
    [
      textBlock('Answer', `${row[1]} licences and leases ${when}, in ${register(table)}.`),
      ...(isGroup
        ? [
            textBlock(
              'Why a group',
              `The table counts these years together and has no count for ${year} alone.`,
            ),
          ]
        : []),
    ],
    context,
    { title: `${row[1]} licences and leases ${when}` },
  );
}

// ---------- Tables with a row for each year ----------

const ofYears = [
  {
    id: 'flaring-satellite',
    asks: /^(?=.*\b(satellite|space|world bank)\b)(?=.*\bflar)/,
    words:
      /^(much|gas|satellite|images?|pictures?|data|space|world|bank|flares?|flared|flaring|estimates?|estimated|according|saw|seen|from|billion|cubic|metres|burnt|year)$/,
  },
  {
    id: 'oil-terminal-concentration',
    asks: /^(?=.*\b(share|percent|percentage|much|concentration)\b)(?=.*\b(five|top)\b)(?=.*\bterminals?\b)/,
    words:
      /^(much|crude|oil|share|percent|percentage|concentration|top|five|largest|biggest|terminals?|come|comes|goes|through|export|output|production|year)$/,
  },
];

function yearReply(question: TaggedQuestion, context: Context): Reply | undefined {
  const words = wordsOf(question);
  const kind = ofYears.find(({ asks }) => asks.test(words));
  const table = tableOf(kind?.id, context);
  const others = words.split(' ').filter((word) => !isAsking(word) && !kind?.words.test(word));
  const [year] = others;
  if (!table || others.length > 1 || (year && !/^(19|20)\d\d$/.test(year))) return undefined;
  const row = year ? table.rows.find(([it]) => String(it) === year) : table.rows.at(-1);
  if (!row)
    return replyFrom(
      question,
      table,
      [
        textBlock(
          'Why',
          `The table has ${listOf(table.rows.map(([it]) => String(it)))}, and no figure for ${year}.`,
        ),
      ],
      context,
      { kind: 'not_covered', title: `${table.shortTitle}: nothing for ${year}` },
    );
  const column =
    kind?.id === 'oil-terminal-concentration'
      ? 'share'
      : /\bflares\b/.test(words)
        ? 'flares'
        : 'total';
  const { label = '', unit = '' } = table.columns.find(({ id }) => id === column) ?? {};
  const value = Number(cellOf(table, row, column));
  const months = cellOf(table, row, 'months');
  const amount = figure(value, unit || 'flares', String(value).split('.')[1]?.length ?? 0);
  return replyFrom(
    question,
    table,
    [
      textBlock('Answer', `${label}, ${months ? `${String(months)} ` : ''}${row[0]}: ${amount}.`),
      textBlock('What it covers', table.description),
    ],
    context,
    { title: `${table.shortTitle}, ${row[0]}: ${amount}` },
  );
}

// ---------- A table as a whole ----------

/** "Licences by contract type": the name of a table and nothing else. */
function wholeTable(question: TaggedQuestion, context: Context): Reply | undefined {
  const [named, ...others] = spansOf(question, 'entity').filter(
    ({ value }) => value.kind === 'table',
  );
  const [id, ...more] = named?.value.ids ?? [];
  const table = tableOf(id, context);
  if (!named || !table || others.length || more.length) return undefined;
  // How two sources of one figure differ is for the intent about reconciliation.
  if (/^(crude-sources-compared|oil-2025-reconciled)$/.test(table.id)) return undefined;
  const isName = question.tokens.every(
    ({ index, text }) =>
      named.tokens.includes(index) || isAsking(text) || ofLicences.test(text) || text === 'table',
  );
  if (!isName || spansOf(question, 'question').some((span) => !span.optional)) return undefined;
  return replyFrom(
    question,
    table,
    [
      {
        type: 'table',
        label: table.shortTitle,
        columns: table.columns.map(({ label, type, unit }) =>
          type === 'number' || type === 'share'
            ? { label, kind: 'number', ...(unit ? { unit } : { digits: 0 }) }
            : { label },
        ),
        rows: table.rows.map((row) =>
          row.map((cell, index) =>
            table.columns[index]?.type === 'year' ? String(cell) : (cell ?? null),
          ),
        ),
      },
      textBlock('What it shows', table.description),
    ],
    context,
  );
}
