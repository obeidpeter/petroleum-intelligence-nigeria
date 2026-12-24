import { formatDate } from '../../../shared/format.ts';
import { describeTerms } from '../../../shared/terms.ts';
import { sourceUses } from '../../lib/labels.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import type { SourceRule } from './terms.tsx';

/** What the terms of a source are and what follows, for the component Terms. */
export function ruleOf({ terms }: RecordOf<'sources'>): SourceRule {
  const { label, means } = sourceUses[terms.policy];
  // These two only repeat the publisher. The others say themselves what this site does.
  const needsMeaning = terms.status === 'stated' || terms.status === 'open-licence';
  return {
    use: label,
    text: describeTerms(terms),
    ...(needsMeaning ? { follows: means } : {}),
    ...(terms.termsUrl ? { url: terms.termsUrl } : {}),
    ...describeDay(terms),
  };
}

function describeDay({ status, termsUrl, decidedOn }: RecordOf<'sources'>['terms']) {
  const day = formatDate(decidedOn);
  if (status === 'not-found') return { dated: `last looked for on ${day}` };
  return status === 'not-applicable' && !termsUrl ? {} : { dated: `read on ${day}` };
}

/** The rules of several sources. Those that say the same are put together. */
export function rulesOf(site: Site, ids: readonly string[]): SourceRule[] {
  const rules = new Map<string, SourceRule & { sources: { id: string; label: string }[] }>();
  for (const id of new Set(ids)) {
    const source = site.get('sources', id);
    const rule = ruleOf(source);
    const key = JSON.stringify(rule);
    const known = rules.get(key) ?? { ...rule, sources: [] };
    known.sources.push({ id, label: source.shortLabel });
    rules.set(key, known);
  }
  return [...rules.values()];
}
