import { linkTo, namedKinds, recordsOf } from '../../shared/kinds.ts';
import { kindsOn, parseSiteLink } from '../../shared/links.ts';
import { oncePer } from '../../shared/once.ts';
import type { SiteData } from '../../shared/types.ts';
import type { Context, Entry, TaggedQuestion } from '../contract.ts';
import { nameInText } from './words.ts';

/** Whether a link has a page, and the page a record with this id. */
export function leadsSomewhere(to: string, data: SiteData): boolean {
  if (to.startsWith('https://')) return true;
  const link = parseSiteLink(to);
  if (!link) return false;
  return (
    link.id === undefined ||
    kindsOn(link.page).some((kind) => data[kind].some((record) => record.id === link.id))
  );
}

/** The names of all records, by "kind/id". */
const recordNames = oncePer(({ data, lexicon }: Context) => {
  const names = new Map<string, string>();
  for (const kind of Object.keys(namedKinds) as (keyof typeof namedKinds)[])
    for (const { id, names: own } of recordsOf(data, kind))
      names.set(`${kind}/${id}`, own[0] ?? id);
  for (const { id, name } of lexicon.bodies.values()) names.set(`body/${id}`, name);
  return names;
});

/** The name of a record, or undefined when there is none: nameOf('asset/bonga', context). */
export const nameFor = (entity: string, context: Context): string | undefined =>
  recordNames(context).get(entity);

/** The link to a record with its label: `See the glossary term "Royalty"`. None without a page. */
export function linkToRecord(
  kind: Entry['kind'],
  id: string,
  context: Context,
): { label: string; to: string } | undefined {
  if (kind === 'body') {
    const { term } = context.lexicon.bodies.get(id) ?? {};
    return term === undefined ? undefined : linkToRecord('term', term, context);
  }
  if (kind === 'measure') {
    const measure = context.measures.get(id)?.measure;
    return measure && { label: `See ${nameInText(measure)} by month`, to: `explore/${id}` };
  }
  const [name, to] = [nameFor(`${kind}/${id}`, context), linkTo(kind, id)];
  return name === undefined || to === undefined
    ? undefined
    : { label: `See the ${namedKinds[kind].noun} "${name}"`, to };
}

/** Links to the records that a question names, at most four. Measures get theirs in respond(). */
export function linksToNamed(
  { spans }: TaggedQuestion,
  context: Context,
): { label: string; to: string }[] {
  const links = spans.flatMap((span) => {
    if (span.confidence < 0.5) return [];
    const [kind, ids]: [Entry['kind'], readonly string[]] | [undefined, []] =
      span.type === 'entity'
        ? [span.value.kind, span.value.ids]
        : span.type === 'place' && span.value.kind === 'state'
          ? ['state', [span.value.id]]
          : [undefined, []];
    const [id, ...others] = ids;
    return (kind && id !== undefined && !others.length && linkToRecord(kind, id, context)) || [];
  });
  return [...new Map(links.map((link) => [link.to, link])).values()].slice(0, 4);
}
