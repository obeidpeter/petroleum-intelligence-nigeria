import { listMeasures } from '../shared/measures.ts';
import { oncePer } from '../shared/once.ts';
import type { SiteData } from '../shared/types.ts';
import { askWhichWord, notUnderstood, refuse } from './account/refuse.ts';
import type {
  AskResponse,
  Context,
  Draft,
  IntentModule,
  Role,
  Tagger,
  TaggedQuestion,
} from './contract.ts';
import { viewOf } from './engine/index.ts';
import { arbitrate, rankIntents, type Candidate, type Verdict } from './intents/arbitrate.ts';
import intentFolders from './intents/index.gen.ts';
import { buildLexicon } from './lexicon/index.ts';
import { readQuestion } from './normalise/index.ts';
import { respond } from './respond/index.ts';
import taggerFolders from './taggers/index.gen.ts';
import { tag } from './taggers/resolve.ts';

const intents: Readonly<Record<string, IntentModule>> = intentFolders;
const taggers: readonly Tagger[] = Object.values(taggerFolders);

/** What is worked out once for a dataset. */
const prepare = oncePer((data: SiteData) => {
  const measures = listMeasures(data);
  const words = [...taggers, ...Object.values(intents)].flatMap((module) => module.words ?? []);
  return {
    lexicon: buildLexicon(data, measures, words),
    measures: new Map(measures.map((measure) => [measure.id, viewOf(measure)])),
    contexts: new Map<string, Context>(),
  };
});

/** The same context for every question on a day, so that taggers can remember things for it. */
export function contextFor(data: SiteData, now: string, role: Role = 'public'): Context {
  const { lexicon, measures, contexts } = prepare(data);
  const key = `${now} ${role}`;
  let context = contexts.get(key);
  if (!context) {
    // Yesterday's is of no use any more.
    if (contexts.size > 3) contexts.clear();
    context = { data, now, role, lexicon, measures };
    contexts.set(key, context);
  }
  return context;
}

/** Everything the assistant thought on the way to an answer, for tests and for debugging. */
export interface Trace {
  question: TaggedQuestion;
  candidates: readonly Candidate[];
  verdict: Verdict;
  response: AskResponse;
}

export function readAndTag(text: string, context: Context): TaggedQuestion {
  const question = readQuestion(text, context.lexicon);
  return { ...question, spans: tag(question, taggers, context) };
}

export function trace(text: string, context: Context): Trace {
  const question = readAndTag(text, context);
  const candidates = rankIntents(intents, question, context);
  const verdict = arbitrate(candidates, question, context);
  const corrections = question.tokens.flatMap((token) => token.corrected ?? []);
  const response = respond(
    verdict.draft ?? withoutAnswer(question, verdict, context),
    { corrections, notUsed: verdict.notUsed },
    context,
  );
  return { question, candidates, verdict, response };
}

function withoutAnswer(question: TaggedQuestion, { stopped }: Verdict, context: Context): Draft {
  return (
    askWhichWord(question) ??
    (stopped ? refuse(question, stopped.account.blocking, context) : notUnderstood(question))
  );
}
