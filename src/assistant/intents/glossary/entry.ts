// The parts that every reply from the glossary has.
import type { Context, Draft, DraftBlock } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import type { Entity } from '../../../shared/types.ts';
import { textBlock } from '../../respond/blocks.ts';

export const termOf = (id: string, { data }: Context): Entity.Term | undefined =>
  data.glossary.find((term) => term.id === id);

/** The definition, and the example in a block of its own. */
export const entryOf = ({ term, definition, example }: Entity.Term, label = term): DraftBlock[] => [
  textBlock(label, definition),
  ...(example ? [{ type: 'text' as const, label: 'Example', text: example }] : []),
];

export const answerFrom = (
  terms: readonly Entity.Term[],
  operation: 'define' | 'compare',
  ctx: Context,
  { title, reading, blocks }: Pick<Draft, 'title' | 'reading' | 'blocks'>,
): Draft => ({
  kind: 'answer',
  title,
  reading,
  query: {
    intent: 'glossary',
    operation,
    measures: [],
    periods: [],
    entities: terms.map(({ id }) => `term/${id}`),
  },
  blocks: blocks ?? [],
  cites: terms.flatMap(({ cites }) => cites),
  links: terms.flatMap(({ id }) => linkToRecord('term', id, ctx) ?? []),
});
