// What the site search finds: every page, and every record that a page shows. A page module hands
// its part to the search with
//
//   search: (site) => entriesOf(site, 'calendar'),
//
// so the names, the texts and the everyday words of each kind of record are written once, here.
import { formatDate } from '../../shared/format.ts';
import type { PageName } from '../../shared/links.ts';
import { shownMeasures } from '../../shared/shown.ts';
import { statusNames } from '../components/layer-shape/shapes.ts';
import { everydayWords } from './everyday-words.ts';
import { linkLabel } from './link-label.ts';
import type { SearchEntry } from './page.ts';
import type { RecordOf, Site } from './site.ts';

/** The page itself, and the records on it. */
export const entriesOf = (site: Site, page: PageName): SearchEntry[] =>
  [pageEntry(site, page), ...records[page](site)].map((entry) => ({
    ...entry,
    ...(everyday.has(entry.to) ? { everyday: everyday.get(entry.to) } : {}),
  }));

const everyday: ReadonlyMap<string, SearchEntry['everyday']> = new Map(
  Object.entries(everydayWords).map(([to, words], place) => [to, { words, place }]),
);

// ---------- Pages ----------

interface PageWords {
  aliases: readonly string[];
  text: string;
}

const pageWords: Record<PageName, PageWords> = {
  home: {
    aliases: ['home', 'dashboard', 'overview', 'latest figures', 'newest figures', 'statistics'],
    text: 'The newest national figures for oil, gas, rigs and fuel, with month, status and source.',
  },
  explore: {
    aliases: ['chart', 'charts', 'graph', 'compare figures', 'monthly figures', 'data explorer'],
    text: 'Every monthly figure as a chart and a table, to compare, download and cite.',
  },
  map: {
    aliases: ['map', 'atlas', 'locations', 'facilities'],
    text: 'Fields, terminals, pipelines, refineries, depots and power stations on one map.',
  },
  states: {
    aliases: ['states', 'state pages', 'all states'],
    text: 'What the map has in each state and in the Federal Capital Territory.',
  },
  assets: {
    aliases: ['facilities', 'all facilities', 'operators'],
    text: 'Every facility on the map as a list, with place, operator and status.',
  },
  business: {
    aliases: ['business', 'permits', 'licences', 'start a business', 'business ideas'],
    text: 'How to start a petroleum business: permits, authorities, fees and steps.',
  },
  fees: {
    aliases: ['fees', 'licence fees', 'permit fees', 'charges', 'fee schedule'],
    text: 'What the regulators charge for licences and permits, as their schedules print it.',
  },
  guide: {
    aliases: ['guide', 'PIA guide', 'petroleum law'],
    text: 'The Petroleum Industry Act in plain words, with the section of the law beside each rule.',
  },
  licensing: {
    aliases: [
      'licensing',
      'oil blocks',
      'blocks on offer',
      'bid round 2026',
      'marginal field round',
    ],
    text: 'What the licensing round offers, who may bid, what it costs and the dates.',
  },
  calendar: {
    aliases: ['calendar', 'dates', 'deadlines', 'due dates', 'filing dates'],
    text: 'Dates of the industry: reports, levies, publications and the licensing round.',
  },
  glossary: {
    aliases: ['dictionary', 'meanings', 'definitions', 'abbreviations', 'acronyms', 'terms'],
    text: 'The words of the industry in plain English, each with its source.',
  },
  catalogue: {
    aliases: ['catalogue', 'downloads', 'download data', 'CSV', 'Excel', 'datasets', 'API'],
    text: 'Every series and table with its source, terms, method and files to download.',
  },
  sources: {
    aliases: ['sources', 'documents', 'references', 'bibliography'],
    text: 'Every document that this site relies on, with publisher, date and terms.',
  },
  changes: {
    aliases: ['changes', 'updates', 'news', 'corrections', 'what is new'],
    text: 'New figures, corrections and new content on this site, the newest first.',
  },
  about: {
    aliases: ['about', 'contact', 'who runs this site', 'method'],
    text: 'What this site is for, how figures are checked and how to cite them.',
  },
  ask: {
    aliases: ['ask', 'assistant', 'chat', 'question', 'AI'],
    text: 'Ask in plain words. Every answer names its sources.',
  },
  search: { aliases: ['find'], text: 'Figures, places, permits, terms and guides by name.' },
};

const pageEntry = (site: Site, page: PageName): SearchEntry => ({
  kind: 'Page',
  name: page === 'home' ? 'Newest national figures' : linkLabel(site, page),
  to: page,
  ...pageWords[page],
});

// ---------- Records ----------

const records: Record<PageName, (site: Site) => SearchEntry[]> = {
  home: () => [],
  explore: (site) =>
    [...shownMeasures(site).values()].map(({ id, name, aliases, description, method }) => ({
      kind: 'Figure',
      name,
      aliases,
      to: `explore/${id}`,
      text: description,
      ...(method ? { more: [method] } : {}),
    })),
  map: (site) =>
    site.layers.map(({ id, label, singular }) => {
      const own = site.assets.filter(({ layer }) => layer === id);
      const running = own.filter(({ status }) => status === 'operating').length;
      return {
        kind: 'Map layer',
        name: label,
        aliases: [singular],
        to: `map/${id}`,
        text: `${own.length} on the map, ${running} of them operating.`,
      };
    }),
  states: (site) =>
    site.states.map(({ id, name, aliases, capital, boundaryName }) => ({
      kind: 'State',
      name: id === 'fct' ? name : `${name} State`,
      aliases: [name, boundaryName, ...aliases],
      to: `states/${id}`,
      text: describeState(capital, site.inState(id).length),
    })),
  assets: (site) =>
    site.assets.map((asset) => ({
      kind: 'Place',
      name: asset.name,
      aliases: asset.aliases,
      to: `assets/${asset.id}`,
      text: `${site.get('layers', asset.layer).singular}, ${asset.geography}`,
      more: [
        `${statusNames[asset.status]}.`,
        ...(asset.operator ? [`Operator: ${asset.operator}.`] : []),
        ...(asset.owners ? [`Owners: ${asset.owners.join(', ')}.`] : []),
        asset.description,
      ],
    })),
  business: (site) =>
    site.routes.map(({ id, name, aliases, promise, permits, steps }) => ({
      kind: 'Business route',
      name,
      aliases,
      to: `business/${id}`,
      text: promise,
      more: [
        ...permits.map(({ title, authority, text }) => `${title}, ${authority}: ${text}`),
        ...steps.map(({ title, text }) => `${title}: ${text}`),
      ],
    })),
  fees: (site) =>
    site.fees.flatMap(({ id, title, authority, rows }) => [
      {
        kind: 'Fee',
        name: title,
        aliases: [],
        to: `fees/${id}`,
        text: `Fees of the ${authority}.`,
      },
      ...rows.map((row) => ({
        kind: 'Fee' as const,
        name: row.item,
        aliases: [],
        to: `fees/${id}`,
        // The table is long, so the page shows only the rows with this name.
        query: { q: row.item },
        text: `${row.printed}. ${row.group}.`,
        more: [title, authority],
      })),
    ]),
  guide: (site) =>
    site.guide.filter(({ guide }) => guide !== 'about').map((item) => guideEntry('Guide', item)),
  licensing: (site) =>
    site.blocks.map(({ id, name, terrain, status, note }) => ({
      kind: 'Licensing block',
      name,
      aliases: [],
      to: `licensing/${id}`,
      text: `${terrain}. ${status}.`,
      ...(note ? { more: [note] } : {}),
    })),
  calendar: (site) =>
    site.calendar.map(({ id, title, text, date, rule, appliesTo }) => ({
      kind: 'Date',
      name: title,
      aliases: [],
      to: `calendar/${id}`,
      text,
      more: [
        ...(date ? [`${formatDate(date)}.`] : []),
        ...(rule ? [rule] : []),
        ...(appliesTo ? [`For: ${appliesTo}`] : []),
      ],
    })),
  glossary: (site) =>
    site.glossary.map(({ id, term, aliases, definition, example }) => ({
      kind: 'Term',
      name: term,
      aliases: [...namesInBrackets(term), ...aliases],
      to: `glossary/${id}`,
      text: definition,
      ...(example ? { more: [example] } : {}),
    })),
  // The explorer shows the series, so the search finds each of them there and not twice.
  catalogue: (site) =>
    site.tables.map(({ id, title, shortTitle, aliases, description, notes }) => ({
      kind: 'Table',
      name: title,
      aliases: [shortTitle, ...aliases],
      to: `catalogue/${id}`,
      text: description,
      more: notes,
    })),
  sources: (site) =>
    site.sources.map(({ id, title, shortLabel, publisher, published, coverage }) => ({
      kind: 'Source',
      name: title,
      aliases: [shortLabel],
      to: `sources/${id}`,
      text: `${publisher}, ${published}`,
      ...(coverage ? { more: [coverage] } : {}),
    })),
  changes: () => [],
  about: (site) =>
    site.guide
      .filter(({ guide }) => guide === 'about')
      .map((item) => guideEntry('About this site', item)),
  ask: () => [],
  // Subjects that readers look for and that the site does not have. The results page says why.
  search: (site) =>
    site.topics
      // Without other names, a topic is a note for the assistant and nothing to look for.
      .filter(({ aliases }) => aliases.length)
      .map(({ label, aliases, reason }) => ({
        kind: 'Not on this site',
        name: label,
        aliases,
        to: 'search',
        query: { q: label },
        text: reason,
      })),
};

const guideEntry = (
  kind: 'Guide' | 'About this site',
  { id, title, summary, paragraphs }: RecordOf<'guide'>,
): SearchEntry => ({
  kind,
  name: title,
  aliases: [],
  to: `guide/${id}`,
  text: summary,
  more: paragraphs.map(({ text }) => text),
});

/** "Fuel oil (LPFO)" is also found as "fuel oil". */
const namesInBrackets = (term: string): string[] => {
  const [, name] = /^(.+?)\s*\([^)]*\)$/.exec(term) ?? [];
  return name ? [name] : [];
};

function describeState(capital: string, places: number): string {
  const count =
    places === 0 ? 'no facility' : places === 1 ? 'one facility' : `${places} facilities`;
  return `The capital is ${capital}. The map has ${count} here.`;
}
