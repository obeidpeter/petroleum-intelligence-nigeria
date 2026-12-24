// Finds the records that a question names: places on the map, routes, regulators, terms and so on.
// The kinds come from src/shared/kinds.ts and the names from the data.
import type { Context, EntityKind, Match, Question, Tagger } from '../../contract.ts';
import { allKinds } from '../../../shared/kinds.ts';
import { nameChecker } from '../../lexicon/senses.ts';
import { hasOrdinaryCapitals, isInCapitals } from '../../normalise/capitals.ts';
import { longestNames } from '../names.ts';
import { range, spanOf } from '../span.ts';
import { familiesIn } from './families.ts';

const entityKinds: readonly EntityKind[] = [
  ...allKinds.flatMap(([kind]) =>
    kind === 'measure' || kind === 'state' || kind === 'topic' ? [] : [kind],
  ),
  'body',
];

const entities: Tagger = {
  tag(question, context) {
    const isName = checkerFor(question, context);
    const families = familiesIn(question, context).filter(({ tokens }) => isName(rangeOf(tokens)));
    const matches = context.lexicon.find(question, entityKinds).flatMap((match): Match[] => {
      if (!isName(match)) return [];
      // "Afam power station" is a short name of one record, and fits another one as well.
      const isShared = families.some(({ tokens }) =>
        range(match.start, match.end).every((index) => tokens.includes(index)),
      );
      const entries = match.entries.filter(({ by }) => !(isShared && by === 'short'));
      return [{ ...match, entries }];
    });
    const names = longestNames(matches, entityKinds).map(({ kind, ids, start, end, options }) =>
      spanOf(question, 'entity', range(start, end), { kind, ids }, options),
    );
    const assets = names.filter(({ value }) => value.kind === 'asset');
    return [
      ...names,
      ...families
        .filter(({ tokens }) =>
          assets.every((span) => !tokens.every((index) => span.tokens.includes(index))),
        )
        .map(({ ids, tokens }) => spanOf(question, 'entity', tokens, { kind: 'asset', ids })),
    ];
  },
  // "Soku" is a town too, and a gas plant is what the site has there.
  settle: (own, rival) =>
    own.type === 'entity' &&
    own.value.kind === 'asset' &&
    rival.type === 'place' &&
    rival.tokens.every((index) => own.tokens.includes(index))
      ? 'own'
      : undefined,
};
export default entities;

const rangeOf = (tokens: readonly number[]) => ({
  start: Math.min(...tokens),
  end: Math.max(...tokens) + 1,
});

/** Companies whose short name is a word or a title elsewhere: "my son", "Mrs Ade". */
const doubtful = /^(son|mrs|nan|von)$/;
/** What the Standards Organisation gives, so "son certificate" is no relative. */
const papers =
  /^(certif\w*|approv\w*|standards?|marks?|permits?|licen\w*|conformity|requirements?)$/;
const verbs = /^(am|was|want|need|have|had|do|will|would|can|could|should|live|work|own|run|plan)$/;

/** Tells whether words that are a name elsewhere are a name in this question. */
function checkerFor(question: Question, { lexicon }: Context) {
  const { tokens } = question;
  const isName = nameChecker(question);
  const states = lexicon.find(question, ['state']);
  const capitalsMatter = hasOrdinaryCapitals(tokens);
  return ({ start, end }: { start: number; end: number }): boolean => {
    const [last, next] = [tokens[end - 1], tokens[end]];
    // "In Omoku I want to open a filling station" is not about Omoku I.
    if (last?.text === 'i' && verbs.test(next?.text ?? '')) return false;
    // "Akwa Ibom power plant" is not the Ibom power plant.
    if (states.some((state) => state.start < start && start < state.end && state.end < end))
      return false;
    if (end - start === 1 && doubtful.test(last?.text ?? '')) {
      const isWritten = capitalsMatter && isInCapitals(last?.surface ?? '');
      return isWritten || papers.test(next?.text ?? '') || tokens.length === 1;
    }
    return isName({ start, end });
  };
}
