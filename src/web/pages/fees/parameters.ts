import { oncePer } from '../../../shared/once.ts';
import { oneOf, words } from '../../lib/query.ts';
import type { Site } from '../../lib/site.ts';
import { authoritiesOf, shortName } from './rows.ts';

export interface AuthorityOption {
  /** Its value in an address: "nmdpra". */
  id: string;
  /** "NMDPRA" */
  name: string;
  /** Both names, the short one first, because a narrow field cuts the end. */
  label: string;
}

export const authorityOptions = oncePer((site: Site): readonly AuthorityOption[] =>
  authoritiesOf(site).map((authority) => {
    const name = shortName(authority);
    const full = authority.replace(/ \([^()]+\)$/, '');
    return { id: name.toLowerCase(), name, label: full === name ? name : `${name}: ${full}` };
  }),
);

/** The name of an item from a search result can be long, and it has to find that item. */
export const longest = 120;

export const filtersOf = oncePer((site: Site) => ({
  q: words({ longest }),
  authority: oneOf<string>({
    what: 'authority',
    options: {
      '': 'All authorities',
      ...Object.fromEntries(authorityOptions(site).map(({ id, name }) => [id, name])),
    },
    usual: '',
  }),
}));
