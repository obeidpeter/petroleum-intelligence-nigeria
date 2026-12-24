// The words that several pages use for one thing. A name that a reader meets on two pages is written
// here once: the pages, the kinds of records, of sources and of dates, and what a source allows.
import type { PageName } from '../../shared/links.ts';
import type { Entity } from '../../shared/types.ts';
import type { Citation } from './site.ts';

interface PageLabel {
  /** Where there is little room: the header, the menu, the path above a title. */
  short: string;
  /** Where the link stands alone: the footer, a list of related pages, a next step. */
  full: string;
}

export const pageLabels: Readonly<Record<PageName, PageLabel>> = {
  home: { short: 'Start', full: 'Start page' },
  explore: { short: 'Explore', full: 'Explore the figures' },
  map: { short: 'Map', full: 'Map of facilities' },
  states: { short: 'States', full: 'States' },
  assets: { short: 'Facilities', full: 'List of facilities' },
  business: { short: 'Business', full: 'Business routes and permits' },
  fees: { short: 'Fees', full: 'Official fees' },
  guide: { short: 'Guide', full: 'Guide to the Petroleum Industry Act' },
  licensing: { short: 'Licensing', full: 'Licensing round' },
  calendar: { short: 'Calendar', full: 'Calendar of dates' },
  glossary: { short: 'Glossary', full: 'Glossary' },
  catalogue: { short: 'Catalogue', full: 'Data catalogue' },
  sources: { short: 'Sources', full: 'Data and sources' },
  changes: { short: 'Changes', full: 'What changed' },
  about: { short: 'About', full: 'About this site' },
  ask: { short: 'Ask', full: 'Ask a question' },
  search: { short: 'Search', full: 'Search' },
};

/** Headings over records of one kind, such as everything that relies on a source or uses a term. */
export const recordLabels: Readonly<Record<Citation['kind'], string>> = {
  series: 'Monthly figures',
  tables: 'Tables',
  assets: 'Facilities on the map',
  routes: 'Business routes',
  fees: 'Official fees',
  guide: 'Guide',
  glossary: 'Glossary',
  calendar: 'Calendar of dates',
  blocks: 'Licensing blocks',
  boundary: 'Shapes on the map',
};

/** The kinds of sources, in the order of a filter. */
export const sourceKinds: Readonly<Record<Entity.Source['kind'], string>> = {
  statistics: 'Statistics',
  legal: 'Laws and regulations',
  fees: 'Fee schedules',
  guidance: 'Guidance',
  reference: 'Reference',
  news: 'Announcements and news',
  geodata: 'Map data',
  institutional: 'Institutions',
};

/** What this site does with a source, by the policy in its terms. describeTerms() says why. */
export const sourceUses: Readonly<
  Record<Entity.Source['terms']['policy'], { label: string; means: string }>
> = {
  publish: { label: 'Used with credit', means: 'The publisher allows reuse, with its name.' },
  aggregates: {
    label: 'Facts and totals cited',
    means:
      'No terms were found that allow more. The site gives single facts and national totals, with the source.',
  },
  link: {
    label: 'Linked only',
    means:
      'The terms bar passing the content on, or the site only describes the document. It repeats no table and no series of figures from it.',
  },
};

/** What the last check of a link found, as a sentence for the page about the source. */
export const linkStates: Readonly<Record<Entity.Source['link']['status'], string>> = {
  ok: 'The address worked when it was last checked.',
  dead: 'The address no longer works.',
  unreachable: 'The address did not answer when it was last checked.',
  'by-hand':
    'The publisher asks automated checks to stay out. Open the link to see whether it still works.',
};

/** What a date is called on which something runs out. It is one of the filings. */
export const renewal = 'Renewal';

/** The kinds of dates in the calendar, in the order of a filter. `one` stands beside one date. */
export const dateKinds: Readonly<Record<Entity.Event['kind'], { all: string; one: string }>> = {
  filing: { all: 'Reports, returns and renewals', one: 'Report or return' },
  levy: { all: 'Levies and funds to pay', one: 'Levy or fund' },
  licensing: { all: 'Licensing round', one: 'Licensing round' },
  publication: {
    all: 'What the regulators publish or decide',
    one: 'Publication or decision',
  },
};
