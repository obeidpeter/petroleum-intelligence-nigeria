// The answer in one line for each kind of thing that the words can name: the newest figure, the
// definition, the place, the licences, the next date.
import { nextDates } from '../../../shared/calendar.ts';
import { formatDateRange, formatDaysAway, formatList } from '../../../shared/format.ts';
import { hasFigure } from '../../../shared/shown.ts';
import { labelInText } from '../../../shared/words.ts';
import type { CitedSource } from '../../components/source/source.tsx';
import type {
  NamedThingProps,
  NotCoveredProps,
} from '../../components/search-results/search-results.tsx';
import { describeStatus } from '../../components/layer-shape/shapes.ts';
import { citedSource, type Cite } from '../../lib/cites.ts';
import type { SearchEntry } from '../../lib/page.ts';
import type { ResultKind } from '../../lib/result-kinds.ts';
import type { Site } from '../../lib/site.ts';
import { firstSentence } from '../../lib/text.ts';
import { feesFor } from '../../lib/uses.ts';
import { simplify } from '../../lib/words.ts';
import { beginning } from './excerpt.ts';
import { markOf, measureOf, newestFigure, recordId } from './results.ts';

/** What one page says about the thing. Several pages can be about the same thing. */
interface Part extends Omit<NamedThingProps, 'id' | 'name' | 'sources'> {
  /** What the sources support. */
  term: string;
  sources: readonly CitedSource[];
}

type Answer = (site: Site, entry: SearchEntry, today: string) => Part;

const cited = (site: Site, cites: readonly Cite[]) => cites.map((cite) => citedSource(site, cite));

const answers: Record<Exclude<ResultKind, 'Not on this site'>, Answer> = {
  Figure(site, entry) {
    const measure = measureOf(site, entry);
    const figure = measure && newestFigure(measure);
    return {
      text: firstSentence(entry.text),
      ...(figure ? { figure } : {}),
      pages: [{ to: entry.to, label: 'Every month' }],
      term: 'Figure',
      sources: cited(
        site,
        // The document of this month, which may be another one than that of the first months.
        (measure?.months.filter(hasFigure).at(-1)?.sources ?? []).map((source) => ({ source })),
      ),
    };
  },
  Term(site, entry) {
    const record = site.get('glossary', recordId(entry));
    const { definition, cites } = record;
    return {
      // Nearly every definition fits whole, and its last sentence can be the one that is wanted.
      text: beginning(definition, 480),
      pages: [
        { to: entry.to, label: 'Glossary' },
        ...feesFor(site, record).map(({ id }) => ({ to: `fees/${id}`, label: 'Fees' })),
      ],
      term: 'Definition',
      sources: cited(site, cites),
    };
  },
  Place(site, entry) {
    const asset = site.get('assets', recordId(entry));
    const { id, geography, status, statusAsOf, operator, description, evidence } = asset;
    return {
      place: {
        mark: markOf(site, asset),
        text: [
          `${site.get('layers', asset.layer).singular}, ${geography}`,
          describeStatus(status, statusAsOf),
          ...(operator ? [`Operator: ${operator}`] : []),
        ].join('. '),
      },
      text: beginning(description),
      pages: [
        { to: entry.to, label: 'The whole record' },
        { to: `map/${id}`, label: 'On the map' },
      ],
      term: 'Record',
      sources: cited(site, evidence.slice(0, 2)),
    };
  },
  State(site, entry) {
    const id = recordId(entry);
    const { capital } = site.get('states', id);
    const own = site.inState(id);
    const counts = site.layers.flatMap(({ id: layer, label, singular }) => {
      const count = own.filter((asset) => asset.layer === layer).length;
      return count ? [`${count} ${labelInText(count === 1 ? singular : label)}`] : [];
    });
    return {
      text: `The capital is ${capital}. ${
        counts.length ? `On the map: ${formatList(counts)}.` : 'The map has no facility here.'
      }`,
      pages: [{ to: entry.to, label: 'What is in the state' }],
      term: '',
      sources: [],
    };
  },
  'Map layer': (_site, entry) => ({
    text: entry.text,
    pages: [{ to: entry.to, label: 'Show them on the map' }],
    term: '',
    sources: [],
  }),
  'Business route'(site, entry) {
    const { promise, permits, sources } = site.get('routes', recordId(entry));
    // Permits that only some businesses need say so after a comma: ", only if you import".
    const licences = permits
      .map(({ title }) => title)
      .filter((title) => /licen[cs]e|permit|certificate/i.test(title) && !/, only /.test(title));
    return {
      text: licences.length ? `${promise} Licences and permits: ${licences.join('; ')}.` : promise,
      pages: [{ to: entry.to, label: 'Permits, costs and steps' }],
      term: 'Permits',
      sources: cited(
        site,
        sources.slice(0, 2).map((source) => ({ source })),
      ),
    };
  },
  Date(site, entry, today) {
    const event = site.get('calendar', recordId(entry));
    const { text, rule, cites } = event;
    const [next] = nextDates(event, today);
    const when = next
      ? `${formatDateRange(next.date, next.endDate)}, ${formatDaysAway(next.date, today)}.`
      : rule
        ? `${rule}.`
        : 'No date is ahead.';
    return {
      text: `${when} ${firstSentence(text)}`,
      pages: [{ to: entry.to, label: 'Calendar of dates' }],
      term: 'Date',
      sources: cited(site, cites),
    };
  },
  Guide: (site, entry) => section(site, entry, 'Read the section'),
  'About this site': (site, entry) => section(site, entry, 'Read the section'),
  Table(site, entry) {
    const { source } = site.get('tables', recordId(entry));
    return {
      text: beginning(entry.text),
      pages: [{ to: entry.to, label: 'The table' }],
      term: 'Table',
      sources: cited(site, [{ source }]),
    };
  },
  'Licensing block'(site, entry) {
    const { source } = site.get('blocks', recordId(entry));
    return {
      text: entry.text,
      pages: [{ to: entry.to, label: 'The licensing round' }],
      term: 'Block',
      sources: cited(site, [{ source }]),
    };
  },
  Source(site, entry) {
    const { id, publisher, published, coverage } = site.get('sources', recordId(entry));
    return {
      text: [`${publisher}, ${published}.`, coverage ?? ''].join(' ').trim(),
      pages: [{ to: entry.to, label: 'What it supports on this site' }],
      term: 'Document',
      sources: cited(site, [{ source: id }]),
    };
  },
  Fee: (_site, entry) => ({
    text: entry.text,
    pages: [{ to: entry.to, label: 'The fee table' }],
    term: '',
    sources: [],
  }),
  Page: (_site, entry) => ({
    text: entry.text,
    pages: [{ to: entry.to, label: 'Open the page' }],
    term: '',
    sources: [],
  }),
};

function section(site: Site, entry: SearchEntry, label: string): Part {
  const { summary, paragraphs } = site.get('guide', recordId(entry));
  const cites = paragraphs.flatMap((paragraph) => paragraph.cites);
  const first = cites.filter(
    ({ source }, at) => cites.findIndex((other) => other.source === source) === at,
  );
  return {
    text: summary,
    pages: [{ to: entry.to, label }],
    term: 'Section',
    sources: cited(site, first.slice(0, 3)),
  };
}

// ---------- Several pages about one thing ----------

/** Kinds in the order in which the buttons to their pages stand. The others come after these. */
const order: readonly ResultKind[] = ['Figure', 'Term', 'Place', 'Business route', 'Guide'];
/** A definition says best what something is. */
const says: readonly ResultKind[] = ['Term', 'Place', 'Business route', 'Guide', 'Figure'];
const placeIn = (kinds: readonly ResultKind[], kind: ResultKind) =>
  (kinds.indexOf(kind) + kinds.length + 1) % (kinds.length + 1);

/**
 * The things that these entries name. Entries with one name are one thing: condensate is a figure
 * and a term.
 */
export function thingsOf(
  site: Site,
  entries: readonly SearchEntry[],
  today: string,
): Omit<NamedThingProps, 'id'>[] {
  const byName = new Map<string, { kind: ResultKind; name: string; part: Part }[]>();
  for (const entry of entries) {
    const { kind, name } = entry;
    if (kind === 'Not on this site') continue;
    const key = simplify(name);
    const same = byName.get(key) ?? [];
    same.push({ kind, name, part: answers[kind](site, entry, today) });
    byName.set(key, same);
  }
  return [...byName.values()].map((all) => {
    const sorted = [...all].sort((a, b) => placeIn(order, a.kind) - placeIn(order, b.kind));
    const [best = sorted[0]] = [...all].sort(
      (a, b) => placeIn(says, a.kind) - placeIn(says, b.kind),
    );
    const figure = sorted.find(({ part }) => part.figure)?.part.figure;
    const place = sorted.find(({ part }) => part.place)?.part.place;
    return {
      name: best?.name ?? '',
      text: best?.part.text ?? '',
      ...(figure ? { figure } : {}),
      ...(place ? { place } : {}),
      pages: sorted.flatMap(({ part }) => part.pages),
      sources: sorted
        .filter(({ part }) => part.sources.length)
        .map(({ part: { term, sources } }) => ({ term, sources })),
    };
  });
}

/** Why the site does not have a subject, and the closest that it has. */
export function notCovered(site: Site, { name }: SearchEntry): Omit<NotCoveredProps, 'id'>[] {
  const topic = site.topics.find(({ label }) => label === name);
  if (!topic) return [];
  const { label, reason, nearest } = topic;
  return [
    { subject: label, reason, pages: nearest.map(({ to, label: text }) => ({ to, label: text })) },
  ];
}
