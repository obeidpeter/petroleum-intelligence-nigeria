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

interface Finder {
  /** Finds any name of any term. The longest stands first, because the first that fits is taken. */
  names: RegExp;
  /** The id of a term by its name. An abbreviation is kept as it is written. */
  ids: ReadonlyMap<string, string>;
}

const finderOf = oncePer((site: Site): Finder => {
  const ids = new Map<string, string>();
  for (const term of site.glossary)
    for (const name of namesOf(term)) {
      const key = isAbbreviation(name) ? name : name.toLowerCase();
      if (!ids.has(key)) ids.set(key, term.id);
    }
  const written = [...ids.keys()]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return {
    names: new RegExp(`(?<![\\p{L}\\p{N}-])(?:${written.join('|')})(?![\\p{L}\\p{N}-])`, 'giu'),
    ids,
  };
});

/**
 * The texts of a page in parts, one list for each text. `except` are the ids of terms that the page
 * is about or explains by itself.
 */
export function linkTerms(
  site: Site,
  texts: readonly string[],
  except: readonly string[] = [],
): TextPart[][] {
  const { names, ids } = finderOf(site);
  const seen = new Set(except);
  return texts.map((text) => {
    const parts: TextPart[] = [];
    let end = 0;
    for (const { 0: found, index } of text.matchAll(names)) {
      const id = ids.get(found) ?? ids.get(found.toLowerCase());
      if (!id || seen.has(id)) continue;
      seen.add(id);
      if (index > end) parts.push(text.slice(end, index));
      parts.push({ text: found, to: `glossary/${id}` });
      end = index + found.length;
    }
    if (end < text.length) parts.push(text.slice(end));
    return parts;
  });
}
