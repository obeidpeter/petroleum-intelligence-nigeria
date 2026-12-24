// Finds the pages of this site that use a term: the ones whose text has its name or its
// abbreviation, and the ones that link to it. Its other names are for the search. They are looser,
// and "light crude" would find the price of Bonny Light.
import { oncePer } from '../../shared/once.ts';
import type { RecordOf, Site } from './site.ts';

type Term = RecordOf<'glossary'>;

/** Where a term is used, in the order in which the page shows them. */
const places = ['guide', 'routes', 'fees', 'calendar', 'series', 'tables', 'assets'] as const;
type Place = (typeof places)[number];

interface Passage {
  place: Place;
  label: string;
  to: string;
  /** What the page says, as it is written and in small letters. */
  text: string;
  small: string;
  /** The site links that the record has. */
  links: readonly string[];
}

export interface Use {
  label: string;
  to: string;
}

/** Everything that the pages say, prepared once. */
const passagesOf = oncePer((site: Site): readonly Passage[] => {
  const passages: Passage[] = [];
  const add = (
    place: Place,
    label: string,
    to: string,
    texts: readonly (string | undefined)[],
    links: readonly string[] = [],
  ) => {
    const text = texts.filter(Boolean).join('\n');
    passages.push({ place, label, to, text, small: text.toLowerCase(), links });
  };

  for (const { id, title, summary, paragraphs, related } of site.guide)
    add(
      'guide',
      title,
      `guide/${id}`,
      [title, summary, ...paragraphs.map(({ text }) => text)],
      related,
    );
  for (const route of site.routes) {
    const { id, name, tier, promise, costs, costNote, steps, permits, stopIf = [] } = route;
    add('routes', name, `business/${id}`, [
      name,
      tier,
      promise,
      costNote,
      ...costs.flatMap(({ label, note }) => [label, note]),
      ...steps.flatMap(({ title, text }) => [title, text]),
      ...permits.flatMap(({ title, authority, text }) => [title, authority, text]),
      ...stopIf,
    ]);
  }
  for (const { id, title, authority, rows } of site.fees)
    add('fees', title, `fees/${id}`, [
      title,
      authority,
      ...rows.flatMap(({ group, item, note }) => [group, item, note]),
    ]);
  for (const { id, title, text, rule, appliesTo } of site.calendar)
    add('calendar', title, `calendar/${id}`, [title, text, rule, appliesTo]);
  for (const { id, name, description, method } of site.series)
    add('series', name, `catalogue/${id}`, [name, description, method]);
  for (const { id, title, description, method, notes, columns } of site.tables)
    add('tables', title, `catalogue/${id}`, [
      title,
      description,
      method,
      ...notes,
      ...columns.map(({ label }) => label),
    ]);
  for (const { id, name, description, precisionNote, operator, capacity } of site.assets)
    add('assets', name, `assets/${id}`, [
      name,
      description,
      precisionNote,
      operator,
      capacity?.basis,
    ]);
  return passages;
});

/** The name of a term, and its abbreviation: "Aviation fuel (ATK)" has both. */
function namesOf({ term }: Term): string[] {
  const [, name = term, inBrackets = ''] = /^(.*?)\s*\(([^)]*)\)$/.exec(term) ?? [];
  // "Department of Petroleum Resources (former)" has no abbreviation there.
  return isAbbreviation(inBrackets) ? [name, inBrackets] : [name];
}

const isAbbreviation = (name: string) => /^\S*\p{Lu}\S*\p{Lu}\S*$/u.test(name);

/**
 * The names of a term, each with the longer names of other terms that it is a part of: "upstream"
 * is in "Nigerian Upstream Petroleum Regulatory Commission". Those are about something else.
 */
function wordsOf(site: Site, term: Term) {
  const others = site.glossary.filter(({ id }) => id !== term.id).flatMap(namesOf);
  return namesOf(term).map((name) => {
    // "CAC" is an abbreviation. In small letters it could be a part of something else.
    const asWritten = isAbbreviation(name);
    const spell = (text: string) => (asWritten ? text : text.toLowerCase());
    const word = spell(name);
    return { word, asWritten, longer: others.map(spell).filter((other) => hasWord(other, word)) };
  });
}

/** The pages that use a term, by the kind of page. */
export function usesOf(site: Site, term: Term): { place: Place; uses: Use[] }[] {
  const words = wordsOf(site, term);
  const link = `glossary/${term.id}`;
  const found = passagesOf(site).filter(
    ({ text, small, links }) =>
      links.includes(link) ||
      words.some(({ word, asWritten, longer }) => hasWord(asWritten ? text : small, word, longer)),
  );
  return places.flatMap((place) => {
    const uses = found
      .filter((passage) => passage.place === place)
      .map(({ label, to }) => ({ label, to }));
    return uses.length ? [{ place, uses }] : [];
  });
}

/** Every use of every term, by the site link of the page. Worked out once, when it is first asked. */
const termsByPage = oncePer((site: Site) => {
  const terms = new Map<string, Term[]>();
  for (const term of site.glossary)
    for (const { to } of usesOf(site, term).flatMap(({ uses }) => uses)) {
      const found = terms.get(to);
      if (found) found.push(term);
      else terms.set(to, [term]);
    }
  return terms;
});

/** The terms that a page uses, in the order of the glossary: termsOn(site, 'guide/pia-overview'). */
export const termsOn = (site: Site, to: string): readonly Term[] => termsByPage(site).get(to) ?? [];

const isLetter = (sign: string | undefined) => sign !== undefined && /[\p{L}\p{N}]/u.test(sign);

/**
 * True when a text has this word somewhere, and not only as a part of another word or of one of the
 * longer names. A plural counts.
 */
function hasWord(text: string, word: string, longer: readonly string[] = []): boolean {
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
    const end = at + word.length;
    const after = text[end] === 's' ? text[end + 1] : text[end];
    if (isLetter(text[at - 1]) || isLetter(after)) continue;
    const isInside = longer.some((name) => text.startsWith(name, at - name.indexOf(word)));
    if (!isInside) return true;
  }
  return false;
}
