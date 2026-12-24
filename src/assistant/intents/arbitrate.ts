// Chooses the intent that answers. Word accounting comes after the scores, so that no score, however
// high, can carry a question whose words were not all understood.
import { account, type Account } from '../account/index.ts';
import type { Context, Draft, IntentModule, Score, Span, TaggedQuestion } from '../contract.ts';
import { floor, reach } from './confidence.ts';
import { checkPromise, isAboutFigures } from './promise.ts';

export interface Candidate {
  /** The folder name of the intent. */
  name: string;
  intent: IntentModule;
  score: Score;
}

export interface Verdict {
  /** Undefined when no intent may answer. */
  draft?: Draft;
  /** Words that nobody used and that do not matter enough to stop the answer. */
  notUsed: readonly string[];
  /** The best intent that was stopped, what it would have said, and by which words. */
  stopped?: { candidate: Candidate; draft: Draft; account: Account };
}

/** Every intent that wants the question, the best first. Equal scores go by priority, then name. */
export function rankIntents(
  intents: Readonly<Record<string, IntentModule>>,
  q: TaggedQuestion,
  ctx: Context,
): Candidate[] {
  return Object.entries(intents)
    .flatMap(([name, intent]): Candidate[] => {
      const score = intent.score(q, ctx);
      if (score && !(score.score >= 0 && score.score <= 1))
        throw new RangeError(`The intent "${name}": a score of ${score.score} is not from 0 to 1`);
      return score && score.score >= floor ? [{ name, intent, score }] : [];
    })
    .sort(
      (a, b) =>
        b.score.score - a.score.score ||
        b.intent.priority - a.intent.priority ||
        (a.name < b.name ? -1 : 1),
    );
}

/**
 * Asks the intents in turn. Once one was stopped by a word it did not understand, no other may pass
 * over that word, or "oil production by Shell" would get the definition of oil. So a later answer
 * has to account for every word, and a later refusal has to fit about as well.
 */
export function arbitrate(
  candidates: readonly Candidate[],
  q: TaggedQuestion,
  ctx: Context,
): Verdict {
  const first = choose(
    candidates.filter(({ intent }) => !intent.speaksLast),
    q,
    ctx,
  );
  if (first.draft?.kind === 'answer') return first;
  const last = choose(
    candidates.filter(({ intent }) => intent.speaksLast),
    q,
    ctx,
  );
  return last.draft ? last : first;
}

function choose(candidates: readonly Candidate[], q: TaggedQuestion, ctx: Context): Verdict {
  let stopped: Verdict['stopped'];
  for (const candidate of candidates) {
    const { intent } = candidate;
    const draft = intent.run(q, ctx);
    if (!draft) continue;
    const score = { ...candidate.score, ...draft };
    checkPromise(candidate.name, score, draft, q, ctx);
    const hasFigures = isAboutFigures(draft);
    const { uses, words = [] } = score;
    const isLoose = score.loose && !hasFigures && !stopped;
    const own = account(q, { uses, words, ...(isLoose ? { loose: true } : {}) });
    // An answer, and a question back, would hide that something was not understood. So would a
    // refusal that speaks of a measure: "Shell's production in December" is not only missing
    // because December is. A refusal about nothing but a subject does not.
    const mayHide = draft.kind === 'answer' || draft.kind === 'clarify' || hasFigures;
    if (mayHide && own.blocking.length) {
      stopped ??= { candidate, draft, account: own };
      continue;
    }
    if (!mayHide && stopped && stopped.candidate.score.score - score.score > reach) continue;
    if (draft.kind === 'answer' && isGuess(score, draft)) continue;
    return { draft, notUsed: own.notUsed };
  }
  return { notUsed: [], ...(stopped ? { stopped } : {}) };
}

/**
 * True for an answer that rests on nothing but weak spans, and for one that chose between the
 * measures an unclear name could mean. It may show all of them.
 */
function isGuess({ uses }: Score, { query }: Draft): boolean {
  const needed = uses.filter((span) => !span.optional);
  const isChosen = (span: Span) =>
    span.type === 'measure' &&
    (span.value.ids.length > 1 || span.value.partial === true) &&
    query.measures.length > 0 &&
    !span.value.ids.every((id) => query.measures.includes(id));
  return (
    (needed.length > 0 && needed.every((span) => span.confidence < 0.5)) || needed.some(isChosen)
  );
}
