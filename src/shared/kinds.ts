// Every kind of record that has a name, in one list. The check for names used twice, the names that
// the assistant knows, and the links to the page of a record all come from it. So a new kind of
// content needs one entry here.
import { kindsOn, type PageName } from './links.ts';
import type { Entity, SiteData } from './types.ts';

/** The parts of the site data that are lists of records with an id. */
export type Collection = {
  [Key in keyof SiteData]: SiteData[Key] extends readonly { id: string }[] ? Key : never;
}[keyof SiteData];

/** What a record is called, and its other names. */
interface Names {
  names: readonly string[];
  aliases?: readonly string[] | undefined;
  /** Its longer texts. They are spelt correctly, so no word in them is a misspelt name. */
  texts?: readonly string[];
}

export interface NamedKind<Item extends { id: string } = { id: string }> {
  /** Where the records are in the site data, and in data/. */
  from: Collection;
  read(item: Item): Names;
  /**
   * True when the names are ordinary words, so that "refinery" also finds "Refineries". The others
   * are proper names: "river" is not Rivers State.
   */
  isCommon: boolean;
  /** Two records may have the same name, such as two events with one title. */
  mayRepeat?: true;
  /** The page that shows a record. */
  page?: PageName;
  /** What one is called in a sentence. */
  noun: string;
}

const defineKind = <Item extends { id: string }>(definition: NamedKind<Item>) => definition;

export const namedKinds = {
  // Besides the series, the assistant knows the derived measures in measures.ts.
  measure: defineKind<Entity.Series>({
    from: 'series',
    read: ({ name, shortName, aliases, description, method = '' }) => ({
      names: [name, shortName],
      aliases,
      texts: [description, method],
    }),
    isCommon: true,
    page: 'explore',
    noun: 'figure',
  }),
  table: defineKind<Entity.Table>({
    from: 'tables',
    read: ({ title, shortTitle, aliases, description, notes }) => ({
      names: [title, shortTitle],
      aliases,
      texts: [description, ...notes],
    }),
    isCommon: true,
    page: 'catalogue',
    noun: 'table',
  }),
  asset: defineKind<Entity.Asset>({
    from: 'assets',
    read: ({ name, aliases, description }) => ({ names: [name], aliases, texts: [description] }),
    isCommon: false,
    page: 'map',
    noun: 'map record',
  }),
  layer: defineKind<Entity.Layer>({
    from: 'layers',
    read: ({ label, singular, aliases }) => ({ names: [label, singular], aliases }),
    isCommon: true,
    page: 'map',
    noun: 'map layer',
  }),
  route: defineKind<Entity.Route>({
    from: 'routes',
    read: ({ name, aliases, promise, costNote, steps, permits, costs }) => ({
      names: [name],
      aliases,
      texts: [
        promise,
        costNote,
        ...[...steps, ...permits].map(({ text }) => text),
        ...costs.map(({ label }) => label),
      ],
    }),
    isCommon: true,
    page: 'business',
    noun: 'business route',
  }),
  term: defineKind<Entity.Term>({
    from: 'glossary',
    read: ({ term, aliases, definition, example = '' }) => ({
      names: [term],
      aliases,
      texts: [definition, example],
    }),
    isCommon: true,
    page: 'glossary',
    noun: 'glossary term',
  }),
  guide: defineKind<Entity.Guide>({
    from: 'guide',
    read: ({ title, aliases, summary, paragraphs }) => ({
      names: [title],
      aliases,
      texts: [summary, ...paragraphs.map(({ text }) => text)],
    }),
    isCommon: true,
    mayRepeat: true,
    page: 'guide',
    noun: 'guide section',
  }),
  event: defineKind<Entity.Event>({
    from: 'calendar',
    read: ({ title, aliases, text }) => ({ names: [title], aliases, texts: [text] }),
    isCommon: true,
    mayRepeat: true,
    page: 'calendar',
    noun: 'calendar event',
  }),
  block: defineKind<Entity.Block>({
    from: 'blocks',
    read: ({ name }) => ({ names: [name] }),
    isCommon: false,
    mayRepeat: true,
    page: 'licensing',
    noun: 'licensing block',
  }),
  state: defineKind<Entity.State>({
    from: 'states',
    read: ({ name, boundaryName, aliases }) => ({ names: [name, boundaryName], aliases }),
    isCommon: false,
    page: 'states',
    noun: 'state',
  }),
  topic: defineKind<Entity.Topic>({
    from: 'topics',
    read: ({ label, aliases, reason }) => ({ names: [label], aliases, texts: [reason] }),
    isCommon: true,
    noun: 'subject',
  }),
};

export type NamedKindId = keyof typeof namedKinds;

/**
 * Lists of records that have no name of their own. A test makes sure that every other list is in
 * namedKinds. Publishers of sources are known as bodies, see src/assistant/lexicon/bodies.ts.
 */
export const withoutNames: readonly string[] = [
  'sources',
  'releases',
  'fees',
  'balances',
  'changes',
];

/** Every kind with its id. */
export const allKinds = Object.entries(namedKinds) as readonly [NamedKindId, NamedKind][];

/** Every record of a kind with its names. */
export const recordsOf = (data: Pick<SiteData, Collection>, id: NamedKindId) => {
  const { from, read }: NamedKind = namedKinds[id];
  return data[from].map((item) => {
    const { names, aliases = [], texts = [] } = read(item);
    return { id: item.id, names, aliases, texts };
  });
};

/** The link to a record, or to the page that lists it: "glossary/royalty", "calendar". */
export function linkTo(id: NamedKindId, record: string): string | undefined {
  const { page }: NamedKind = namedKinds[id];
  return page && kindsOn(page).length ? `${page}/${record}` : page;
}
