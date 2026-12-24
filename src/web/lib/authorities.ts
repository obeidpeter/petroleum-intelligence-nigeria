// Who grants a permit or sets a fee. Records name an authority by its short name, "NMDPRA", and the
// fee tables have the full one: "Nigerian Midstream and Downstream ... Authority (NMDPRA)".
import { oncePer } from '../../shared/once.ts';
import type { Site } from './site.ts';

export interface Authority {
  /** As the record writes it: "NMDPRA", or "FRSC and the depot". */
  name: string;
  /** The full name, when a record of the site has it. */
  full?: string;
  /** A site link to the term that explains it. */
  to?: string;
}

const known = oncePer((site: Site): ReadonlyMap<string, Authority> => {
  const authorities = new Map<string, Authority>();
  for (const { authority } of site.fees) {
    const [, full, name] = /^(.+) \(([^()]+)\)$/.exec(authority) ?? [];
    if (name && full) authorities.set(name, { name, full });
  }
  for (const { id, term, aliases, category } of site.glossary)
    for (const name of aliases) {
      const isInstitution = category === 'institutions' && /^\p{Lu}+$/u.test(name);
      if (!isInstitution && !authorities.has(name)) continue;
      authorities.set(name, { full: term, ...authorities.get(name), name, to: `glossary/${id}` });
    }
  return authorities;
});

/** What the site knows about an authority. The name alone, when it knows no more. */
export const authorityOf = (site: Site, name: string): Authority =>
  known(site).get(name) ?? { name };

/** Who decides in a case, and the page that says what each one does. For LegalNote. */
export const deciders = {
  nuprc: { label: 'NUPRC', to: 'guide/pia-commission' },
  nmdpra: { label: 'NMDPRA', to: 'guide/pia-authority' },
  minister: { label: 'the Minister', to: 'guide/pia-minister' },
  ncdmb: { label: 'NCDMB', to: 'glossary/ncdmb' },
  revenue: { label: 'the Nigeria Revenue Service', to: 'glossary/nigeria-revenue-service' },
} as const;
export type Decider = keyof typeof deciders;
