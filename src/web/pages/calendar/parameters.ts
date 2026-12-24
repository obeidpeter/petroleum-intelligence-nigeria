import { dateKinds } from '../../lib/labels.ts';
import { oneOf } from '../../lib/query.ts';

export type DateKind = keyof typeof dateKinds;

export const kinds = Object.keys(dateKinds) as readonly DateKind[];

/** The words for each choice of the filter. The empty text stands for all of them. */
export const kindOptions = {
  '': 'All kinds',
  ...(Object.fromEntries(kinds.map((kind) => [kind, dateKinds[kind].all])) as Record<
    DateKind,
    string
  >),
};

export const filters = {
  kind: oneOf({ what: 'kind of date', options: kindOptions, usual: '' }),
};
