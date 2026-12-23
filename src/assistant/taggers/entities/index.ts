// Finds the records that a question names: places on the map, routes, regulators, terms and so on.
// The kinds come from src/shared/kinds.ts and the names from the data.
import type { EntityKind, Tagger } from '../../contract.ts';
import { allKinds } from '../../../shared/kinds.ts';
import { longestNames } from '../names.ts';
import { range, spanOf } from '../span.ts';

const kinds: readonly EntityKind[] = [
  ...allKinds.flatMap(([kind]) =>
    kind === 'measure' || kind === 'state' || kind === 'topic' ? [] : [kind],
  ),
  'body',
];

const entities: Tagger = {
  tag: (question, { lexicon }) =>
    longestNames(lexicon.find(question, kinds), kinds).map(({ kind, ids, start, end, options }) =>
      spanOf(question, 'entity', range(start, end), { kind, ids }, options),
    ),
};
export default entities;
