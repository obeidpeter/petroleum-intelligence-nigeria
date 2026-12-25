// Tables of what people ask in words of their own, and the sentence of the site that answers it. A
// search for shared words finds the wrong sentence when the question says "silent" and the text says
// "does not answer". A row knows what is asked, and the sentence comes from data/ as it stands there.
// known/ and about/ have the tables.
import { byId } from '../../shared/by-id.ts';
import { oncePer } from '../../shared/once.ts';
import type { Context, Draft, TaggedQuestion } from '../contract.ts';
import { prose } from '../respond/blocks.ts';
import { linkToRecord } from '../respond/links.ts';
import { capital, recordHeadline } from '../respond/words.ts';
import { indexesOf } from '../taggers/span.ts';
import { has, textCites, titleFrom, wordsLike } from './business.ts';
import { certain } from './confidence.ts';
import { isYesNo } from './claims.ts';
import { contentQuery, type Reply } from './reply.ts';
import { leftOver } from './left-over.ts';
import { officialDocuments } from './site/reply.ts';
import { leansBack, partOfText, type Cite, type Part } from './texts.ts';

export interface Known {
  /** The record: "guide/<id>", "term/<id>", "event/<id>", "route/<id>" or "asset/<id>". */
  at: string;
  /** Part of each sentence that answers, in the order in which they are shown. */
  says: readonly string[];
  /** Each of these has to be in the question, in any order. They are written as for `has`. */
  ask: readonly string[];
  /** Any of these makes it another question. */
  not?: string;
  /** Words that may be there too and change nothing: "my father has", "on 10 December". */
  also?: string;
  /**
   * The first line, when the sentence cannot stand alone. It has no figure. "…" stands for the
   * sentence from the words of `says` on.
   */
  title?: string;
  /** What the sentence means for a question that starts with "is", "may" or "do". */
  yes?: 'Yes' | 'No';
}

const asList = (value: string | readonly string[]): readonly string[] =>
  typeof value === 'string' ? [value] : value;

/** Construct a rule with the same field order as Known. Every call labels the fields so
 * the matching conditions remain explicit even when only some are needed. */
export function rule(
  says: string | Known['says'],
  ask: string | Known['ask'],
  not?: string,
  also?: string,
  title?: string,
  yes?: Known['yes'],
): Omit<Known, 'at'> {
  return {
    says: asList(says),
    ask: asList(ask),
    ...(not ? { not } : {}),
    ...(also ? { also } : {}),
    ...(title ? { title } : {}),
    ...(yes ? { yes } : {}),
  };
}

/** The rows by record. */
export type Rows = readonly (readonly [at: string, ...rows: readonly Omit<Known, 'at'>[]])[];

interface Source {
  name: string;
  /** "business route", for the line that says what was read. */
  kind: string;
  parts: readonly Part[];
  link: { label: string; to: string } | undefined;
}

/** The record of a row with its texts in sentences. */
export function sourceOf(at: string, ctx: Context): Source | undefined {
  const { data } = ctx;
  const [kind = '', id = ''] = at.split('/');
  const link = (own: 'guide' | 'term' | 'event') => linkToRecord(own, id, ctx);
  if (kind === 'guide') {
    const it = byId(data.guide, id);
    return (
      it && {
        name: it.title,
        kind: 'guide',
        parts: [
          ...it.paragraphs.map(({ text, cites }) => partOfText(text, cites)),
          partOfText(
            it.summary,
            it.paragraphs.flatMap(({ cites }) => cites),
          ),
        ],
        link: link('guide'),
      }
    );
  }
  if (kind === 'term') {
    const it = byId(data.glossary, id);
    return (
      it && {
        name: it.term,
        kind: 'glossary entry',
        parts: [it.definition, it.example ?? ''].flatMap((text) =>
          text ? [partOfText(text, it.cites)] : [],
        ),
        link: link('term'),
      }
    );
  }
  if (kind === 'event') {
    const it = byId(data.calendar, id);
    return (
      it && {
        name: it.title,
        kind: 'calendar event',
        parts: [partOfText(it.text, it.cites)],
        link: link('event'),
      }
    );
  }
  if (kind === 'asset') {
    const it = byId(data.assets, id);
    return (
      it && {
        name: it.name,
        kind: 'map record',
        parts: [
          partOfText(it.description, it.evidence),
          ...(it.geography ? [partOfText(`Where it is: ${it.geography}.`, it.evidence)] : []),
        ],
        link: linkToRecord('asset', id, ctx),
      }
    );
  }
  const it = byId(data.routes, id);
  if (!it) return undefined;
  const own = (text: string, cites?: readonly Cite[]) =>
    partOfText(text, cites?.length ? cites : textCites(it, text));
  return {
    name: it.name,
    kind: 'business route',
    parts: [
      ...it.permits.map(({ text, validity = '', cites }) =>
        own(`${text} ${validity}`.trim(), cites),
      ),
      ...it.steps.map(({ text }) => own(text)),
      ...it.costs.flatMap(({ note }) => (note ? own(note) : [])),
      ...(it.stopIf ?? []).map((text) => own(text)),
      own(it.costNote),
    ],
    link: { label: `See the business route "${it.name}"`, to: `business/${it.id}` },
  };
}

const sources = oncePer((ctx: Context) => {
  const found = new Map<string, Source | undefined>();
  return (at: string): Source | undefined => {
    if (!found.has(at)) found.set(at, sourceOf(at, ctx));
    return found.get(at);
  };
});

/** The sentences of a row, each with the part that it stands in. */
export const sentencesFor = ({ says }: Known, { parts }: Source) =>
  says.flatMap((piece) => {
    const part = parts.find(({ sentences }) => sentences.some((it) => it.includes(piece)));
    const text = part?.sentences.find((it) => it.includes(piece));
    return part && text ? [{ part, text }] : [];
  });

/** The rows of a table, one by one. */
export const rowsOf = (table: Rows): readonly Known[] =>
  table.flatMap(([at, ...rows]) => rows.map((row) => ({ at, ...row })));

/** The answer of the first row that fits and that knows the words of the question. */
export function replyFromRows(
  rows: readonly Known[],
  q: TaggedQuestion,
  ctx: Context,
): Reply | undefined {
  for (const row of rows) {
    const { ask, not } = row;
    const fits = ask.every((pattern) => has(q, pattern)) && !(not && has(q, not));
    // A later row may know the words that this one leaves over.
    const reply = fits && replyFrom(row, q, ctx);
    if (reply) return reply;
  }
  return undefined;
}

function replyFrom(row: Known, q: TaggedQuestion, ctx: Context): Reply | undefined {
  const source = sources(ctx)(row.at);
  const found = source && sentencesFor(row, source);
  const [first, ...others] = found ?? [];
  if (!source || !first) return undefined;
  const read = [...row.ask, ...(row.also ? [row.also] : [])].flatMap((it) => wordsLike(q, it));
  const texts = source.parts.flatMap(({ sentences }) => sentences).join(' ');
  const left = leftOver(q, ctx, read, texts);
  if (!left) return undefined;
  const { tokens, spans } = q;

  const lead = row.yes && isYesNo(q) ? `${row.yes}. ` : '';
  const heading = recordHeadline(source.name, source.kind);
  const named = [first, ...others].flatMap(({ part }) => part.cites);
  const documents = named.length ? undefined : officialDocuments(ctx);
  const draft: Draft = {
    kind: 'answer',
    title: `${lead}${titleOf(row, first.text)}`,
    reading: `${heading}.`,
    query: { ...contentQuery([row.at]), intent: intentOf(row.at) },
    blocks: [
      prose('Answer', [first, ...others].map(({ text }) => text).join(' ')),
      ...restOf(
        first.part,
        [first, ...others].map(({ text }) => text),
      ),
      ...(documents ? [documents.block] : []),
    ],
    cites: documents ? documents.cites : named,
    links: source.link ? [source.link] : [],
  };
  return {
    score: certain,
    reason: 'a question that this site knows in other words',
    // A time that is only named, such as the year of the round, promises no figure.
    uses: spans.filter((span) => !span.optional && !/^(period|measure|unit)$/.test(span.type)),
    words: indexesOf(tokens.filter((token) => !left.includes(token))),
    loose: true,
    draft: { ...draft, title: capital(draft.title) },
  };
}

const intentOf = (at: string) =>
  at.startsWith('route/')
    ? 'route'
    : at.startsWith('term/')
      ? 'glossary'
      : /^guide\/(about|methods)-/.test(at)
        ? 'meta'
        : 'content';

/** "The bid guarantee …": the sentence goes on from the words that answer. */
const titleOf = ({ title, says: [piece = ''] }: Known, text: string): string =>
  title?.replace('…', text.slice(text.indexOf(piece)).replace(/\.$/, '')) ?? firstLine(text, piece);

/** A sentence that leans on the one before it starts at the words that answer. */
function firstLine(text: string, piece: string): string {
  const own = leansBack(text) ? text.slice(text.indexOf(piece)) : text;
  return own.length > 200 ? (titleFrom(own) ?? own) : own.replace(/\.$/, '');
}

/** The rest of the paragraph, so that no condition is lost. */
function restOf({ sentences }: Part, shown: readonly string[]) {
  const rest = sentences.filter((text) => !shown.includes(text)).join(' ');
  return rest ? [prose('More from this text', rest)] : [];
}
