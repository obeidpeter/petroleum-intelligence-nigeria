// Links the words of a text to the glossary, each term at its first use on a page and not again.
import { oncePer } from '../../shared/once.ts';
import type { TextPart } from '../components/linked-text/linked-text.tsx';
import type { RecordOf, Site } from './site.ts';

/** "NUPRC", "MDGIF" and "LNG", but not "Nigerian Content Board". */
const isAbbreviation = (name: string) => /^\S*\p{Lu}\S*\p{Lu}\S*$/u.test(name);

/**
 * The names under which a text would mean this term and nothing else: its own name, the one in
 * brackets, and abbreviations. The other names are for the search, and "gas" or "light" are looser.
 */
function namesOf({ term, aliases }: RecordOf<'glossary'>): string[] {
  const [, name = term, inBrackets = ''] = /^(.*?)\s*\(([^)]*)\)$/.exec(term) ?? [];
  return [name, ...[inBrackets, ...aliases].filter(isAbbreviation)];
}

/** A name of a term in a text, and where it stands. */
interface Found {
  id: string;
  start: number;
  end: number;
}

/** Finds the terms in a text of the records. The texts stay the same, so each is read once. */
const finderOf = oncePer((site: Site): ((text: string) => readonly Found[]) => {
  /** The id of a term by its name. An abbreviation is kept as it is written. */
  const ids = new Map<string, string>();
  for (const term of site.glossary)
    for (const name of namesOf(term)) {
      const key = isAbbreviation(name) ? name : name.toLowerCase();
      if (!ids.has(key)) ids.set(key, term.id);
    }
  // The longest stands first, because the first that fits is taken.
  const written = [...ids.keys()]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // A regulator that "reserves the right" to do something has no reserves of oil.
  const names = new RegExp(
    `(?<![\\p{L}\\p{N}-])(?:${written.join('|')})(?![\\p{L}\\p{N}-]| the right\\b)`,
    'giu',
  );
  const read = (text: string): Found[] =>
    [...text.matchAll(names)].flatMap(({ 0: name, index }) => {
      const id = ids.get(name) ?? ids.get(name.toLowerCase());
      return id ? [{ id, start: index, end: index + name.length }] : [];
    });

  const known = new Map<string, readonly Found[]>();
  return (text) => {
    const found = known.get(text) ?? read(text);
    known.set(text, found);
    return found;
  };
});

/**
 * The texts of a page in parts, one list for each text. They are texts of the records, never words
 * that a reader typed. `except` are the ids of terms that the page is about or explains by itself.
 */
export function linkTerms(
  site: Site,
  texts: readonly string[],
  except: readonly string[] = [],
): TextPart[][] {
  const termsIn = finderOf(site);
  const seen = new Set(except);
  return texts.map((text) => {
    const parts: TextPart[] = [];
    let done = 0;
    for (const { id, start, end } of termsIn(text)) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (start > done) parts.push(text.slice(done, start));
      parts.push({ text: text.slice(start, end), to: `glossary/${id}` });
      done = end;
    }
    if (done < text.length) parts.push(text.slice(done));
    return parts;
  });
}
