// What the page about the licensing rounds shows on a day, worked out from the records.
import { citedSource, listedSource } from '../../lib/cites.ts';
import type { CitedParagraph } from '../../components/cited-text/cited-text.tsx';
import type { DatedItem } from '../../components/dated-list/dated-list.tsx';
import type { CitedSource, ListedSource } from '../../components/source/source.tsx';
import { datedItem, datedItems } from '../../lib/dates.ts';
import { linkLabel } from '../../lib/link-label.ts';
import type { PageRequest } from '../../lib/page.ts';
import { readQuery, type QueryNotice } from '../../lib/query.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { firstSentence } from '../../lib/text.ts';
import { termsOn } from '../../lib/uses.ts';
import { hasWords, terrainsOf, toRows, type TerrainRow } from './blocks.ts';
import { everyRound, filtersOf, toValue } from './parameters.ts';
import { roundOn, roundsOf, type Round, type RoundDate, type Task } from './round.ts';

type Section = RecordOf<'guide'>;

export interface LinkTo {
  to: string;
  label: string;
}

export interface Paragraph extends CitedParagraph {
  text: string;
  /** Its id on the page, for one that tells where the documents of the round do not agree. */
  place?: string;
}

/** One section of the guide on this page. */
export interface Part {
  id: PartId;
  title: string;
  summary: string;
  paragraphs: readonly Paragraph[];
  /** The section in the guide. */
  to: string;
  reviewedOn: string;
}

/** A date of the round with its documents. */
export interface ShownDate extends Pick<RoundDate, 'name' | 'date' | 'endDate' | 'lastSafeDay'> {
  isDeadline: boolean;
  who: string | undefined;
  text: string;
  sources: readonly CitedSource[];
}

export interface LicensingProps {
  today: string;
  round: Pick<Round, 'name' | 'tasks'>;
  now: readonly ShownDate[];
  /** The next date after today. */
  next: ShownDate | undefined;
  last: ShownDate | undefined;
  /** The day on which the dates were last compared with the documents. */
  datesReadOn: string | undefined;
  /** The website of the round, which has the newest state. */
  portal: CitedSource | undefined;
  /** How many blocks the round has in each terrain. */
  onOffer: readonly { terrain: string; count: number }[];
  /** What the documents of the round disagree about, for what a bidder can still do. */
  warnings: readonly { place: string; text: string }[];
  ahead: readonly DatedItem[];
  over: readonly DatedItem[];
  /** Dates of the licensing rules that belong to no round. */
  otherDates: readonly DatedItem[];
  parts: readonly Part[];
  blocks: {
    q: string;
    /** The label of the terrain that is chosen, and its value in the address. */
    terrain: string;
    terrains: readonly { value: string; label: string }[];
    round: string;
    rounds: readonly string[];
    rows: readonly TerrainRow[];
    count: number;
    /** All blocks of the round that is chosen. */
    total: number;
    /** How many more match in other terrains. */
    elsewhere: number;
    source: CitedSource | undefined;
  };
  notices: readonly QueryNotice[];
  documents: readonly ListedSource[];
  terms: readonly LinkTo[];
  related: readonly LinkTo[];
}

/** The sections of the guide in the order of this page, by the ends of their ids. */
const order = ['timetable', 'eligibility', 'fees', 'bids', 'blocks', '2025-results', 'changes'];
export type PartId = string;

/** What a reader can do as long as it is not too late, and the parts that matter for it. */
const partsFor: Readonly<Record<Task, readonly PartId[]>> = {
  apply: ['timetable', 'eligibility'],
  bid: ['bids', 'fees'],
};

export function load({ site, query, today }: PageRequest): LicensingProps {
  const { values, notices } = readQuery(query, filtersOf(site));
  const [newest = ''] = roundsOf(site);
  const round = roundOn(site, newest, today);
  const sections = sectionsOf(site);
  const parts = sections.map((section) => toPart(site, section));
  const open = (['apply', 'bid'] as const).filter((task) => isOpen(round, task));
  const show = (date: RoundDate): ShownDate => toShown(site, date);
  const toItem = ({ event, name, ...when }: RoundDate): DatedItem => {
    const { id, who, rule, certainty, sources } = datedItem(site, event, when);
    // Without its text, because the part around the list explains all dates together.
    return {
      id,
      when,
      title: name,
      ...(who ? { who } : {}),
      ...(rule ? { rule } : {}),
      ...(when.lastSafeDay >= today && certainty ? { certainty } : {}),
      sources,
    };
  };
  const [next] = round.ahead;
  const last = round.dates.at(-1);
  return {
    today,
    round: { name: round.name, tasks: round.tasks },
    now: round.now.map(show),
    next: next && show(next),
    last: last && show(last),
    datesReadOn: round.dates.map(({ event }) => event.reviewedOn).sort()[0],
    portal: portalOf(site, newest),
    onOffer: terrainsOf(site).flatMap((terrain) => {
      const own = site.blocks.filter(
        (block) => block.round === newest && block.terrain === terrain,
      );
      return own.length ? [{ terrain, count: own.length }] : [];
    }),
    warnings: parts
      .filter(({ id }) => open.some((task) => partsFor[task].includes(id)))
      .flatMap(({ paragraphs }) =>
        paragraphs.flatMap(({ place, text }) =>
          place ? [{ place, text: firstSentence(text) }] : [],
        ),
      ),
    ahead: [...round.now, ...round.ahead].sort(byDate).map(toItem),
    over: round.over.map(toItem),
    otherDates: datedItems(
      site,
      site.calendar.filter(
        ({ id, kind }) => kind === 'licensing' && !/^licensing-round-\d{4}-/.test(id),
      ),
      { from: today },
    ),
    parts,
    blocks: loadBlocks(site, values),
    notices,
    documents: documentsOf(site, sections),
    terms: termsOf(site, sections),
    related: relatedOf(site, sections),
  };
}

const byDate = (a: RoundDate, b: RoundDate) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** True while bidders can do this, or still have to prepare for it. */
const isOpen = ({ tasks }: Round, task: Task) =>
  task === 'apply'
    ? tasks.apply?.isOver === false
    : tasks.apply?.isOver === true && tasks.bid?.isOver === false;

const toShown = (
  site: Site,
  { event, name, date, endDate, lastSafeDay }: RoundDate,
): ShownDate => ({
  name,
  date,
  ...(endDate ? { endDate } : {}),
  lastSafeDay,
  isDeadline: event.deadline !== 'on',
  who: event.appliesTo,
  text: event.text,
  sources: event.cites.map((cite) => citedSource(site, cite)),
});

/** The website that NUPRC runs for a round. */
function portalOf(site: Site, round: string): CitedSource | undefined {
  const source = site.find('sources', `nuprc-licensing-round-${round}`);
  return source && citedSource(site, { source: source.id });
}

// ---------- The guide ----------

const prefix = 'licensing-round-';
const partId = ({ id }: Section): PartId => id.slice(prefix.length);

/** The sections in the order of this page. One that is new stands after them. */
function sectionsOf(site: Site): Section[] {
  const place = (section: Section) => {
    const at = order.indexOf(partId(section));
    return at < 0 ? order.length : at;
  };
  return site.guide
    .filter(({ guide }) => guide === 'licensing-round')
    .sort((a, b) => place(a) - place(b) || a.order - b.order);
}

/**
 * The words with which the guide says that documents of the round do not agree. A bidder has to
 * meet these paragraphs before the rest.
 */
const saysTheyDiffer = /\bdiffers?\b|\bnot (?:fully )?agree\b|\bexplanatory notes say\b/;

const toPart = (site: Site, section: Section): Part => ({
  id: partId(section),
  title: section.title,
  summary: section.summary,
  paragraphs: section.paragraphs.map(({ text, cites }, index) => ({
    text,
    sources: cites.map((cite) => citedSource(site, cite)),
    ...(saysTheyDiffer.test(text) ? { place: `${partId(section)}-${index + 1}` } : {}),
  })),
  to: `guide/${section.id}`,
  reviewedOn: section.reviewedOn,
});

/** The documents behind the sections, the one that most paragraphs rest on first. */
function documentsOf(site: Site, sections: readonly Section[]): ListedSource[] {
  const counts = new Map<string, number>();
  for (const { source } of sections.flatMap(({ paragraphs }) =>
    paragraphs.flatMap(({ cites }) => cites),
  ))
    counts.set(source, (counts.get(source) ?? 0) + 1);
  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([source]) => listedSource(site, { source }));
}

/** The terms that the sections use, the ones that most of them use first. */
function termsOf(site: Site, sections: readonly Section[]): LinkTo[] {
  const counts = new Map<string, { term: string; count: number }>();
  for (const section of sections)
    for (const { id, term } of termsOn(site, `guide/${section.id}`))
      counts.set(id, { term, count: (counts.get(id)?.count ?? 0) + 1 });
  return [...counts]
    .sort(([, a], [, b]) => b.count - a.count || a.term.localeCompare(b.term, 'en'))
    .map(([id, { term }]) => ({ to: `glossary/${id}`, label: term }));
}

/** Other sections of the guide that these name. */
function relatedOf(site: Site, sections: readonly Section[]): LinkTo[] {
  const links = new Set(sections.flatMap(({ related = [] }) => related));
  return [...links]
    .filter((link) => link.startsWith('guide/') && !link.startsWith(`guide/${prefix}`))
    .map((to) => ({ to, label: linkLabel(site, to) }));
}

// ---------- Blocks ----------

function loadBlocks(
  site: Site,
  { q, terrain, round }: { q: string; terrain: string; round: string },
): LicensingProps['blocks'] {
  const inRound = site.blocks.filter((block) => round === everyRound || block.round === round);
  const matches = q ? inRound.filter((block) => hasWords(block, q)) : inRound;
  const found = matches.filter((block) => !terrain || toValue(block.terrain) === terrain);
  const [first] = inRound;
  return {
    q,
    terrain,
    terrains: terrainsOf(site).map((label) => ({ value: toValue(label), label })),
    round,
    rounds: roundsOf(site),
    rows: toRows(site, found),
    count: found.length,
    total: inRound.length,
    elsewhere: matches.length - found.length,
    source: first && citedSource(site, { source: first.source }),
  };
}
