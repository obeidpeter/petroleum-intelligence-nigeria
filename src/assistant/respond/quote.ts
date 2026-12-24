// What a record says, together with the sources that say it and the page that shows it. An intent
// names the text by its address, so that every sentence it repeats has its place in a source.
import { formatMoney } from '../../shared/format.ts';
import type { NamedKindId } from '../../shared/kinds.ts';
import type { Context, Draft, DraftBlock, ParsedQuery } from '../contract.ts';
import { linkToRecord } from './links.ts';

export interface Quote {
  /** What the text is about: the title of the section, the term or the permit. */
  label: string;
  text: string;
  cites: NonNullable<Draft['cites']>;
  /** For Draft.links. */
  links: NonNullable<Draft['links']>;
  /** For ParsedQuery.entities: "guide/pia-authority". A document has none. */
  entities: string[];
}

/**
 * The text at an address:
 *   pia-authority/1                             the second paragraph of a section of the guide
 *   pia-authority                               its summary, with the sources of the whole section
 *   term/depot                                  the definition of a term
 *   route/filling-station/licence-to-operate    a permit of a route, with the page to apply on
 *   sources/neiti                               a document, with what it covers
 *   fees/ndpc-registration-2024/0               the first line of a table of fees
 *
 * A "+" before the address: the page is linked, and its text is left out.
 *
 * Undefined when there is no such text, because made-up data has other records. A test of the
 * intent has to make sure that the data of the site has them all.
 */
export function quote(address: string, context: Context): Quote | undefined {
  if (address.startsWith('+')) {
    const own = quote(address.slice(1), context);
    return own && { ...own, text: '', cites: [] };
  }
  const parts = address.split('/');
  if (!Object.hasOwn(readers, parts[0] ?? '')) parts.unshift('guide');
  const [kind, id = '', part] = parts;
  const found = readers[kind as keyof typeof readers](id, part, context);
  if (!found) return undefined;
  const { apply, ...rest } = found;
  if (kind === 'sources')
    return { ...rest, links: [{ label: `About: ${rest.text}`, to: address }], entities: [] };
  if (kind === 'fees') return { ...rest, links: [], entities: [] };
  const link = linkToRecord(kind as NamedKindId, id, context);
  return (
    link && {
      ...rest,
      links: [...(apply ? [{ label: `Where to apply: ${rest.label}`, to: apply }] : []), link],
      entities: [`${kind}/${id}`],
    }
  );
}

/**
 * Those that exist, in order. The addresses have a space between them. Several paragraphs of a
 * section, or lines of a table, are "pia-authority/0-2".
 */
export const quotes = (addresses: string, context: Context): Quote[] =>
  addresses.split(' ').flatMap((address) => {
    const [, path = address, first, last] = /^(.*\/)(\d+)-(\d+)$/.exec(address) ?? [];
    return last === undefined
      ? (quote(address, context) ?? [])
      : Array.from(
          { length: Number(last) - Number(first) + 1 },
          (_, at) => quote(`${path}${Number(first) + at}`, context) ?? [],
        ).flat();
  });

/** The parts of a draft that come from quotes. */
export interface Quoted extends Required<Pick<Draft, 'cites' | 'links'>> {
  blocks: DraftBlock[];
  entities: string[];
}

/**
 * Puts quotes together. Several paragraphs of one section become a list.
 * respond() puts the same sources and links together.
 */
export function fromQuotes(all: readonly Quote[]): Quoted {
  const texts = new Map<string, string[]>();
  for (const { label, text } of all.filter((item) => item.text))
    texts.set(label, [...(texts.get(label) ?? []), text]);
  return {
    blocks: [...texts].map(([label, own]) =>
      own.length > 1
        ? { type: 'list', label, items: own.map((text) => ({ text })) }
        : { type: 'text', label, text: own.join() },
    ),
    cites: all.flatMap((item) => item.cites),
    links: all.flatMap((item) => item.links),
    entities: all.flatMap((item) => item.entities),
  };
}

/** What an intent adds to the quotes. */
export interface Frame extends Pick<Draft, 'title' | 'reading'> {
  query: Pick<ParsedQuery, 'intent'> & Partial<ParsedQuery>;
  before?: readonly DraftBlock[] | undefined;
  after?: readonly DraftBlock[] | undefined;
  cites?: Draft['cites'] | undefined;
  links?: Draft['links'] | undefined;
  results?: Draft['results'] | undefined;
}

/** An answer in the words of the records. Null when made-up data has none of the texts. */
export function answerFrom(from: string, frame: Frame, context: Context): Draft | null {
  const { title, reading, query, before = [], after = [], cites = [], links = [], results } = frame;
  const said = fromQuotes(quotes(from, context));
  if (from && !said.blocks.length) return null;
  // The definition of a body starts with the sentence that is the title.
  const start = `${title.replace(/^(?:Yes|No|In part)\. /, '')}. `;
  const blocks = said.blocks.map((block) =>
    block.type === 'text' && block.text.startsWith(start)
      ? { ...block, text: block.text.slice(start.length) }
      : block,
  );
  return {
    kind: 'answer',
    title,
    reading,
    query: {
      operation: 'describe',
      measures: [],
      periods: [],
      ...query,
      entities: [...(query.entities ?? []), ...said.entities],
    },
    blocks: [...before, ...blocks, ...after],
    cites: [...said.cites, ...cites],
    links: [...said.links, ...links],
    ...(results && { results }),
  };
}

type Found = (Pick<Quote, 'label' | 'text' | 'cites'> & { apply?: string | undefined }) | undefined;

/** "2024", "January 2016 to May 2026", but not "2026 licensing round" or "Boundaries of 2022". */
const years = /^(?:[A-Z][a-z]+ )?(?:to [A-Z][a-z]+ )?\d{4}(?: to (?:[A-Z][a-z]+ )?\d{4})?(?:,|$)/;

const readers = {
  guide(id: string, part: string | undefined, { data }: Context): Found {
    const section = data.guide.find((item) => item.id === id);
    const all = section?.paragraphs ?? [];
    const paragraphs = part === undefined ? all : all.slice(Number(part), Number(part) + 1);
    const text = part === undefined ? section?.summary : paragraphs[0]?.text;
    return section && text
      ? {
          label: section.title,
          text: id.startsWith('pia-') ? withNames(text) : text,
          cites: paragraphs.flatMap((item) => item.cites),
        }
      : undefined;
  },
  term(id: string, _part: string | undefined, { data }: Context): Found {
    const term = data.glossary.find((item) => item.id === id);
    return term && { label: term.term, text: term.definition, cites: term.cites };
  },
  route(id: string, part: string | undefined, { data }: Context): Found {
    const route = data.routes.find((item) => item.id === id);
    const permit = route?.permits.find((item) => item.id === part);
    return (
      permit && {
        // The text says "the department" or "the Council", so the label has to say which one.
        label: `${permit.title}${permit.title.includes(permit.authority) ? '' : `, ${permit.authority}`} (${route?.name})`,
        text: withoutFees(permit.text),
        cites: permit.cites,
        apply: permit.apply,
      }
    );
  },
  sources(id: string, _part: string | undefined, { data }: Context): Found {
    const source = data.sources.find((item) => item.id === id);
    return (
      source && {
        label: 'Document',
        text: `${source.title}.${years.test(source.period ?? '') ? ` It covers ${source.period}.` : ''}`,
        cites: [{ source: id }],
      }
    );
  },
  fees(id: string, part: string | undefined, { data }: Context): Found {
    const table = data.fees.find((item) => item.id === id);
    const row = table?.rows[Number(part)];
    if (!table || !row) return undefined;
    const amount = row.amount === null ? 'no amount' : formatMoney(row.amount, row.currency);
    return {
      label: table.title,
      text: `${row.item}: ${amount}.${row.note ? ` ${row.note}` : ''}`,
      cites: [{ source: table.source, locator: row.locator }],
    };
  },
};

/**
 * The guide to the Act speaks of "the Commission" and "the Authority", as the Act does. Its pages
 * say who that is at the top, and one paragraph alone does not.
 */
const withNames = (text: string): string =>
  text
    .replace(/(Upstream Petroleum Regulatory Commission)(?! \()/g, '$1 (NUPRC)')
    .replace(/(Downstream Petroleum Regulatory Authority)(?! \()/g, '$1 (NMDPRA)')
    .replace(/\bthe (?:midstream and downstream )?Authority\b/gi, 'NMDPRA')
    .replace(/\bthe Commission\b/gi, 'NUPRC')
    .replace(/\b[Tt]he Board\b/g, 'NCDMB');

/** The page of a route has the fees next to the text. A quote does not. */
const withoutFees = (text: string): string =>
  text
    .split(/(?<=[.?!”]) (?=[\p{Lu}“])/u)
    .filter((sentence) => !/\bfees? shown\b/i.test(sentence))
    .join(' ');
