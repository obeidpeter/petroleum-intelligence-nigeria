// Who regulates what: asked from the side of a body ("what does NUPRC do") and from the side of an
// activity ("who do I go to for a depot licence"). Also how to register with a body, which one took
// over from which, and what a body does not do.
import type { Context, Draft, IntentModule, TaggedQuestion } from '../../contract.ts';
import { allPhrases } from '../../taggers/phrases.ts';
import { range, spansOf } from '../../taggers/span.ts';
import { firstUnderstood, saidIn, smallWords } from '../subject-words.ts';
import { confidence } from '../confidence.ts';
import { activities } from './duties.ts';
import { draftOf, repliesTo, type Asked } from './frames.ts';
import { roles } from './roles.ts';

function lookUpIn(question: TaggedQuestion, context: Context) {
  const named = spansOf(question, 'entity').flatMap(({ value: { kind, ids }, tokens }) => {
    const body = kind === 'body' ? context.lexicon.bodies.get(ids[0] ?? '') : undefined;
    return body && roles[body.id] ? [{ body, tokens }] : [];
  });
  const names = new Map(
    named.flatMap(({ body, tokens }) =>
      // The old name of a body that has a new one.
      tokens.map(
        (token) => [token, question.tokens[token]?.text === 'firs' ? 'firs' : body.id] as const,
      ),
    ),
  );
  const found = allPhrases(activities, question).filter(
    ({ start, end }) => !range(start, end).some((at) => names.has(at)),
  );
  const homes = spansOf(question, 'place').filter(({ value }) => value.kind !== 'country');
  const denials = spansOf(question, 'polarity');
  const said = saidIn(question, names);
  const asked: Asked = {
    context,
    said,
    bodies: [...new Set(named.map(({ body }) => body))],
    duties: [...new Set(found.map(({ meaning }) => meaning))],
    homes: homes.map(({ surface }) => surface),
    isDenied: denials.length > 0 || /\bnot?\b/.test(said.text),
  };
  const tokens = [
    ...names.keys(),
    ...found.flatMap(({ start, end }) => range(start, end)),
    ...[...homes, ...denials].flatMap((span) => span.tokens),
  ];
  // "Who handles the tax on petrol" is not two questions.
  if (asked.duties.length > 1 && !/\b(and|or)\b/.test(said.text)) return undefined;
  return firstUnderstood(question, repliesTo(asked), ({ score = confidence.certain, knows }) => ({
    score,
    reason: 'which body does what',
    uses: [],
    words: [...new Set([...tokens, ...said.places(smallWords, ...knows)])],
  }));
}

const regulators: IntentModule = {
  priority: 48,
  words: activities.words.filter((word) => word.length > 4),

  score: (question, context) => lookUpIn(question, context)?.score ?? null,
  run(question, context): Draft | null {
    const { candidate } = lookUpIn(question, context) ?? {};
    return candidate ? draftOf(candidate, context) : null;
  },
};
export default regulators;
