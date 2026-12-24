import { sourceKinds } from '../../lib/labels.ts';
import { oneOf, wholeNumber, words } from '../../lib/query.ts';

/** The filters of the list. */
export const filters = {
  /** Long enough for the full name of a regulator. */
  q: words({ longest: 80 }),
  kind: oneOf({ what: 'kind', options: { '': 'All kinds', ...sourceKinds }, usual: '' }),
};

/** The list is in parts. A filter leads back to the first one. */
export const part = wholeNumber({ what: 'page of the list', least: 1, most: 999, usual: 1 });
