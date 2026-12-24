// Questions about the site itself: how recent the figures are, where they come from, whether to rely
// on them, how to use them, and what is not here. The texts are those of the pages.
import type { Context, Draft, IntentModule, TaggedQuestion } from '../../contract.ts';
import { spansOf } from '../../taggers/span.ts';
import { asking, firstUnderstood, oneOf, saidIn, smallWords } from '../subject-words.ts';
import { confidence } from '../confidence.ts';
import { aboutFigures } from './figures.ts';
import { draftOf } from './reply.ts';
import { fromTopics } from './topics.ts';

/** Words for the site and what is on it. */
const siteWords = oneOf(
  'site website page portal platform assistant data dataset database figure number information info',
  'statistic record value series them they any some',
);

function repliesTo(question: TaggedQuestion, context: Context) {
  // A body has one name here, however it is written.
  const names = spansOf(question, 'entity').flatMap(({ value: { kind, ids }, tokens }) =>
    kind === 'body' ? tokens.map((token) => [token, ids[0] ?? ''] as const) : [],
  );
  const said = saidIn(question, new Map(names));
  // "The oil figure for June is wrong". Which one it is does not matter to a topic that knows "#".
  const about = question.spans.filter(({ type }) => /measure|period|entity/.test(type));
  const named = /\b(data|figures?|numbers?)\b/.test(said.text)
    ? about.flatMap((span) => span.tokens)
    : [];
  return firstUnderstood(
    question,
    [...fromTopics(said, context), ...aboutFigures(question, context)],
    ({ knows, tokens = [] }) => ({
      score: confidence.certain,
      reason: 'a question about the site',
      uses: [],
      words: [
        ...tokens,
        ...said.places(smallWords, siteWords, asking, ...knows),
        ...(knows[0]?.has('#') ? named : []),
      ],
    }),
  );
}

const site: IntentModule = {
  priority: 46,
  words: ['excel', 'download', 'dataset', 'reliable', 'accurate', 'website', 'provisional'],

  score: (question, context) => repliesTo(question, context)?.score ?? null,
  run(question, context): Draft | null {
    const { candidate } = repliesTo(question, context) ?? {};
    return candidate ? draftOf(candidate, context) : null;
  },
};
export default site;
