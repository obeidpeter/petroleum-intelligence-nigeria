import { oneOf, words } from '../../lib/query.ts';
import { resultKinds, type ResultKind } from '../../lib/result-kinds.ts';

/** How the address names a kind of result: "business-route". */
export const kindId = (kind: ResultKind): string => kind.toLowerCase().replaceAll(' ', '-');

/** The kinds that have a list of their own. A subject that is not on this site has none. */
const kinds = (Object.keys(resultKinds) as ResultKind[]).filter(
  (kind) => kind !== 'Not on this site',
);

/** The kind with this id in the address, or undefined for all of them. */
export const kindOf = (id: string): ResultKind | undefined =>
  kinds.find((kind) => kindId(kind) === id);

export const parameters = {
  q: words({ longest: 100 }),
  kind: oneOf({
    what: 'kind of result',
    options: {
      '': 'All results',
      ...Object.fromEntries(kinds.map((kind) => [kindId(kind), resultKinds[kind]])),
    } as Record<string, string>,
    usual: '',
  }),
};
