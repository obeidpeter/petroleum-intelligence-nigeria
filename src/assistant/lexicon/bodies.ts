import type { SiteData } from '../../shared/types.ts';
import type { Body } from '../contract.ts';
import { splitName } from './names.ts';

/**
 * The regulators, agencies and companies that the data knows, as one list.
 *
 * Two kinds of record speak of them: glossary terms of the category "institutions", and sources,
 * which name their publisher. A term and a publisher are the same body when the term has the id of
 * the publisher, or when one of the names of the term is the name or the id of the publisher: "NNPC
 * Limited" has the alias "NNPC", and "nnpc" is a publisher id. The body then has the id of the
 * publisher, because sources and routes use that one. A term without a publisher keeps its own id,
 * and a publisher without a term has no `term`.
 *
 * The category also holds a few terms that are no bodies, such as an Act. They can be found as a
 * "term" too, so an intent that explains terms finds them either way.
 */
export function listBodies({ glossary, sources }: SiteData): Map<string, Body> {
  const publishers = new Map<string, { id: string; name: string; sources: string[] }>();
  for (const { publisherId: id, publisher: name, id: source } of sources) {
    const known = publishers.get(id);
    if (known) known.sources.push(source);
    else publishers.set(id, { id, name, sources: [source] });
  }
  const byName = new Map(
    [...publishers.values()].flatMap((publisher) =>
      [publisher.name, publisher.id].map((name) => [splitName(name).join(' '), publisher] as const),
    ),
  );

  const bodies = new Map<string, Body>();
  for (const term of glossary.filter((item) => item.category === 'institutions')) {
    const names = [term.term, ...term.aliases];
    const publisher =
      publishers.get(term.id) ??
      names.map((name) => byName.get(splitName(name).join(' '))).find((item) => item !== undefined);
    const id = publisher?.id ?? term.id;
    // Two terms about one publisher: the first keeps it.
    if (bodies.has(id)) continue;
    bodies.set(id, {
      id,
      name: term.term,
      aliases: publisher ? [...term.aliases, publisher.name] : term.aliases,
      term: term.id,
      sources: publisher?.sources ?? [],
    });
  }
  for (const { id, name, sources: own } of publishers.values())
    if (!bodies.has(id)) bodies.set(id, { id, name, aliases: [], sources: own });
  return bodies;
}
