// Questions that people put in words of their own, answered with the sentence of the site that says
// it: see table.ts. This intent goes before every search, because it knows what its words mean.
import { byId } from '../../../shared/by-id.ts';
import { oncePer } from '../../../shared/once.ts';
import type { Context, Draft, TaggedQuestion } from '../../contract.ts';
import { prose } from '../../respond/blocks.ts';
import { linkToRecord } from '../../respond/links.ts';
import { capital, recordHeadline } from '../../respond/words.ts';
import { indexesOf } from '../../taggers/span.ts';
import { has, textCites, titleFrom, wordsLike } from '../business.ts';
import { certain } from '../confidence.ts';
import { isYesNo } from '../claims.ts';
import { contentQuery, replyingWith, type Reply } from '../reply.ts';
import { leftOver } from '../left-over.ts';
import { leansBack, partOfText, type Cite, type Part } from '../texts.ts';
import { known, type Known } from './table.ts';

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
        parts: [partOfText(it.definition, it.cites)],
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
        parts: [partOfText(it.description, it.evidence)],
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

export default replyingWith(60, (q, ctx) => {
  const row = known.find(
    ({ ask, not }) => ask.every((pattern) => has(q, pattern)) && !(not && has(q, not)),
  );
  return row && replyFrom(row, q, ctx);
});

function replyFrom(row: Known, q: TaggedQuestion, ctx: Context): Reply | undefined {
  const source = sources(ctx)(row.at);
  const found = source && sentencesFor(row, source);
  const [first, ...others] = found ?? [];
  if (!source || !first) return undefined;
  const read = row.ask.flatMap((pattern) => wordsLike(q, pattern));
  const texts = source.parts.flatMap(({ sentences }) => sentences).join(' ');
  const left = leftOver(q, ctx, read, texts);
  if (!left) return undefined;
  const { tokens, spans } = q;

  const lead = row.yes && isYesNo(q) ? `${row.yes}. ` : '';
  const heading = recordHeadline(source.name, source.kind);
  const cites = [first, ...others].flatMap(({ part }) => part.cites);
  const draft: Draft = {
    kind: 'answer',
    title: `${lead}${titleOf(row, first.text)}`,
    reading: `${heading}.`,
    query: { ...contentQuery([row.at]), intent: row.at.startsWith('route/') ? 'route' : 'content' },
    blocks: [
      prose('Answer', [first, ...others].map(({ text }) => text).join(' ')),
      ...restOf(
        first.part,
        [first, ...others].map(({ text }) => text),
      ),
    ],
    cites,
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
