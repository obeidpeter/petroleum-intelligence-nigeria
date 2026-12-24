import { entriesOf } from '../../lib/entries.ts';
import { everydayMeanings } from '../../lib/everyday-words.ts';
import type { PageModule, PageRequest, SearchEntry } from '../../lib/page.ts';
import { readQuery } from '../../lib/query.ts';
import { resultKinds, type ResultKind } from '../../lib/result-kinds.ts';
import { listNames } from '../../lib/search.ts';
import type { Site } from '../../lib/site.ts';
import { shorten, toDescription, toTitle } from '../../lib/text.ts';
import { simplify } from '../../lib/words.ts';
import { notCovered, thingsOf } from './answers.ts';
import { byStatus } from './by-status.ts';
import { countWanted } from './excerpt.ts';
import { kindId, kindOf, parameters } from './parameters.ts';
import { toResult } from './results.ts';
import { SearchPage, type SearchProps } from './search.tsx';

const most = {
  /** Things that the words name. More of them would be a list, and that follows anyway. */
  named: 3,
  /** Facilities with the status that the words ask for. */
  withStatus: 12,
  /** Subjects that this site does not have and that the words are only a part of. */
  notCovered: 2,
  /** Results of one kind among the others, and on the page of that kind. */
  ofKind: 4,
  inList: 100,
  /** Names that look like the words, when nothing was found. */
  similar: 4,
};

function load({ site, query, today, find }: PageRequest): SearchProps {
  const { values, notices } = readQuery(query, parameters);
  const { q } = values;
  if (!q) return { q, notices };

  const { entries, named, partly, readAs, words } = find(q);
  const kind = kindOf(values.kind);
  const isSubject = (entry: SearchEntry) => entry.kind === 'Not on this site';
  const fits = (entry: SearchEntry) => !kind || entry.kind === kind;

  const names = new Set<string>();
  const things: SearchEntry[] = [];
  const others: SearchEntry[] = [];
  for (const [place, entry] of entries.entries()) {
    if (isSubject(entry) || !fits(entry)) continue;
    const name = simplify(entry.name);
    const isThing = place < named && (names.has(name) || names.size < most.named);
    if (isThing) names.add(name);
    (isThing ? things : others).push(entry);
  }

  const groups = new Map<ResultKind, SearchEntry[]>();
  for (const entry of others) groups.set(entry.kind, [...(groups.get(entry.kind) ?? []), entry]);
  const asked = words.join(' ');
  const meaning = Object.hasOwn(everydayMeanings, asked) && things.length > 0;
  const nothing = !things.length && !others.length;
  const subjects = kind ? [] : entries.filter(isSubject);
  // Where nothing else was found, a subject that only has the words is still the best answer. So is
  // one that comes before everything else that has a part of them: "petrol price today".
  const isMeant = (entry: SearchEntry) =>
    nothing || entries.indexOf(entry) < named || (partly && entry === entries[0]);
  const list = kind ? undefined : statusList(site, q);
  return {
    q,
    notices,
    found: {
      ...(list ? { byStatus: list } : {}),
      ...(readAs ? { readAs } : {}),
      ...(meaning ? { meaning: everydayMeanings[asked] } : {}),
      partly,
      ...(kind ? { kind: resultKinds[kind] } : {}),
      things: thingsOf(site, things, today),
      subjects: subjects
        .filter(isMeant)
        .slice(0, most.notCovered)
        .flatMap((entry) => notCovered(site, entry)),
      total: others.length,
      groups: [...groups].map(([own, all]) => {
        const count = kind ? most.inList : all.length > most.ofKind + 1 ? most.ofKind : all.length;
        return {
          title: resultKinds[own],
          total: all.length,
          results: all.slice(0, count).map((entry) => toResult(site, entry, words)),
          ...(kind ? {} : { all: { to: 'search', query: { q, kind: kindId(own) } } }),
        };
      }),
      otherSubjects: subjects
        // One that only mentions the words helps nobody who has found something else.
        .filter((entry) => !isMeant(entry) && isAbout(entry, words))
        .slice(0, most.notCovered)
        .flatMap((entry) => notCovered(site, entry)),
      similar: nothing && !subjects.length ? find.similar(q, most.similar) : [],
    },
  };
}

/** The facilities for words such as "working refineries". */
function statusList(site: Site, typed: string): NonNullable<SearchProps['found']>['byStatus'] {
  const answer = byStatus(site, typed);
  if (!answer) return undefined;
  const { title, says, layer, state, status, found } = answer;
  const entries = new Map(entriesOf(site, 'assets').map((entry) => [entry.to, entry]));
  const shown = found.slice(0, most.withStatus);
  return {
    title,
    says,
    results: shown.flatMap(({ id }) => {
      const entry = entries.get(`assets/${id}`);
      return entry ? toResult(site, entry, []) : [];
    }),
    total: found.length,
    // Without one that has the status, the list of all of them says how each of them is.
    query: {
      layers: layer.id,
      ...(state ? { state: state.id } : {}),
      ...(found.length ? { status } : {}),
    },
  };
}

/**
 * True when the names of an entry have all the words. A single word has to be in the first name,
 * because the others are phrases, such as "offshore jobs".
 */
const isAbout = (entry: SearchEntry, words: readonly string[]) =>
  countWanted(
    listNames(entry)
      .slice(0, words.length > 1 ? undefined : 1)
      .join(' '),
    words,
  ) === words.length;

export default {
  id: 'search',
  paths: ['/search'],
  load,
  head({ q, found }) {
    if (!found)
      return {
        title: 'Search this site',
        description:
          'Finds figures, facilities, states, permits, fees, dates, terms and guides by name, also with a small spelling mistake.',
      };
    const { byStatus: list, kind, things, subjects, total } = found;
    const [thing] = things;
    const [subject] = subjects;
    return {
      title: toTitle(
        `“${shorten(q, 40)}”`,
        kind ? `: search results, ${kind.toLowerCase()}` : ': search results',
      ),
      description: toDescription(
        list
          ? `${list.title}. ${list.says}`
          : thing
            ? `${thing.name}: ${thing.text}`
            : subject
              ? `Not on this site: ${subject.subject}. ${subject.reason}`
              : `Search results on this site for “${q}”: ${total || 'none'}.`,
      ),
    };
  },
  component: SearchPage,
  addresses: () => ['/search'],
  examples: () => ['/search?q=condensate', '/search?q=oil&kind=source'],
  search: (site) => entriesOf(site, 'search'),
} satisfies PageModule<SearchProps>;
