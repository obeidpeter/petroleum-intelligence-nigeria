// Who regulates what: asked from the side of a body ("what does NUPRC do") and from the side of an
// activity ("who do I go to for a depot licence"). Also how to register with a body, which one took
// over from which, and what a body does not do.
import type { Context, Draft, IntentModule, TaggedQuestion } from '../../contract.ts';
import { allPhrases } from '../../taggers/phrases.ts';
import { range, spansOf, tokensOf } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';
import { firstUnderstood, saidIn, smallWords } from '../subject-words.ts';
import { certain } from '../confidence.ts';
import { activities } from './duties.ts';
import { draftOf, repliesTo, type Asked } from './frames.ts';
import { roles } from './roles.ts';

function lookUpIn(q: TaggedQuestion, ctx: Context) {
  const named = spansOf(q, 'entity').flatMap(({ value: { kind, ids }, tokens }) => {
    const body = kind === 'body' ? ctx.lexicon.bodies.get(ids[0] ?? '') : undefined;
    return body && roles[body.id] ? [{ body, tokens }] : [];
  });
  const names = new Map(
    named.flatMap(({ body, tokens }) =>
      // The old name of a body that has a new one.
      tokens.map((token) => [token, q.tokens[token]?.text === 'firs' ? 'firs' : body.id] as const),
    ),
  );
  const found = allPhrases(activities, q).filter(
    ({ start, end }) => !range(start, end).some((at) => names.has(at)),
  );
  const homes = spansOf(q, 'place').filter(({ value }) => value.kind !== 'country');
  const denials = spansOf(q, 'polarity');
  const said = saidIn(q, names);
  const asked: Asked = {
    ctx,
    said,
    bodies: unique(named.map(({ body }) => body)),
    duties: unique(found.map(({ meaning }) => meaning)),
    homes: homes.map(({ surface }) => surface),
    isDenied: denials.length > 0 || /\bnot?\b/.test(said.text),
  };
  const tokens = [
    ...names.keys(),
    ...found.flatMap(({ start, end }) => range(start, end)),
    ...tokensOf([...homes, ...denials]),
  ];
  // "How do I apply for a job in the Commission" is no question about its duties.
  if (spansOf(q, 'topic').some(({ value }) => value.ids.includes('jobs'))) return undefined;
  // "Who handles the tax on petrol" is not two questions.
  if (asked.duties.length > 1 && !/\b(and|or)\b/.test(said.text)) return undefined;
  return firstUnderstood(q, repliesTo(asked), ({ score = certain, knows }) => ({
    score,
    reason: 'which body does what',
    uses: [],
    words: unique([...tokens, ...said.places(smallWords, ...knows)]),
  }));
}

const regulators: IntentModule = {
  priority: 48,
  words: activities.words.filter((word) => word.length > 4),

  score: (q, ctx) => lookUpIn(q, ctx)?.score ?? null,
  run(q, ctx): Draft | null {
    const { candidate } = lookUpIn(q, ctx) ?? {};
    return candidate ? draftOf(candidate, ctx) : null;
  },
};
export default regulators;
