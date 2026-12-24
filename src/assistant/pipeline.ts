import { listMeasures } from '../shared/measures.ts';
import { oncePer } from '../shared/once.ts';
import type { SiteData } from '../shared/types.ts';
import { account } from './account/index.ts';
import { askWhichWord, notUnderstood, refuse } from './account/refuse.ts';
import type {
  AskResponse,
  Context,
  Draft,
  IntentModule,
  Option,
  Role,
  Span,
  SpanType,
  Tagger,
  TaggedQuestion,
} from './contract.ts';
import { viewOf } from './engine/index.ts';
import { arbitrate, rankIntents, type Candidate, type Verdict } from './intents/arbitrate.ts';
import intentFolders from './intents/index.gen.ts';
import { firstOf, leftOut } from './intents/parts.ts';
import { figureNamed } from './intents/reply.ts';
import { buildLexicon } from './lexicon/index.ts';
import { readQuestion } from './normalise/index.ts';
import { respond } from './respond/index.ts';
import taggerFolders from './taggers/index.gen.ts';
import { tag } from './taggers/resolve.ts';
import { spansOf } from './taggers/span.ts';

const allIntents: Readonly<Record<string, IntentModule>> = intentFolders;
const taggers: readonly Tagger[] = Object.values(taggerFolders);

/** What is worked out once for a dataset. */
const prepare = oncePer((data: SiteData) => {
  const measures = listMeasures(data);
  const words = [...taggers, ...Object.values(allIntents)].flatMap((module) => module.words ?? []);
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
  /**
   * Questions that an intent offered to choose from and that the assistant does not understand
   * itself. The visitor does not see them. One here is a mistake in the intent.
   */
  dropped: readonly Option[];
}

export interface TraceOptions {
  /** The intents to ask, by name. All of them when left out. A test of one intent asks only that. */
  intents?: Readonly<Record<string, IntentModule>>;
}

/** What a question about figures is made of. */
const figureSpans: ReadonlySet<SpanType> = new Set(['measure', 'period', 'operation', 'unit']);

export function readAndTag(text: string, context: Context): TaggedQuestion {
  const question = readQuestion(text, context.lexicon);
  return { ...question, spans: tag(question, taggers, context) };
}

export function trace(
  text: string,
  context: Context,
  { intents = allIntents }: TraceOptions = {},
): Trace {
  const read = (own: string) => {
    const question = readAndTag(own, context);
    const candidates = rankIntents(intents, question, context);
    return { question, candidates, verdict: arbitrate(candidates, question, context) };
  };
  /** Whether a question leads to a reply that takes every word of it into account. */
  const works = (option: Option) => {
    const kind = read(option.question).verdict.draft?.kind;
    return kind === 'answer' || kind === 'not_covered';
  };

  /** "What was oil production in March, and can I export it?" The rest is named as not answered. */
  const firstAlone = (question: TaggedQuestion): Draft | undefined => {
    const { first, others = [] } = firstOf(question) ?? {};
    // "How much was crude, and how much was condensate by Shell": the last words may be about both.
    const mayBeAboutBoth = (other: string) => {
      const { question: tagged, verdict: own } = read(other);
      const isAboutFigures =
        tagged.spans.some(({ type }) => figureSpans.has(type)) ||
        tagged.tokens.some(({ text }) => /^(each|those|these|them)$/.test(text));
      const isAnswered = own.draft?.kind === 'answer' && own.draft.query.measures.length > 0;
      return isAboutFigures && !isAnswered;
    };
    const draft = first && !others.some(mayBeAboutBoth) && read(first).verdict.draft;
    return draft && draft.kind === 'answer'
      ? { ...draft, blocks: [leftOut(others), ...(draft.blocks ?? [])] }
      : undefined;
  };

  const { question, candidates, verdict } = read(text);
  const reasons = spansOf(question, 'period').flatMap(({ value }) =>
    value.form === 'month' ? (value.because ?? []) : [],
  );
  const tried = verdict.draft ?? askWhichWord(question);
  const options = tried?.options?.filter(works) ?? [];
  const isOpen = tried?.kind === 'clarify' && options.length < 2;
  const draft =
    tried && !isOpen
      ? { ...tried, ...(tried.options ? { options } : {}) }
      : (firstAlone(question) ?? withoutAnswer(question, verdict, context));
  const corrections = question.tokens.flatMap((token) => token.corrected ?? []);
  return {
    question,
    candidates,
    verdict,
    response: respond(
      { ...draft, reading: [draft.reading, ...reasons].join(' ') },
      { corrections, notUsed: verdict.notUsed },
      context,
    ),
    dropped: (verdict.draft?.options ?? []).filter((option) => !options.includes(option)),
  };
}

/**
 * A question that names a measure or a time asks for a figure. The refusal then says what stood in
 * the way, even when no intent wanted the question.
 */
function withoutAnswer(question: TaggedQuestion, { stopped }: Verdict, context: Context): Draft {
  const lacking = figureNamed(question);
  if (stopped) return refuse(question, stopped.account.blocking, context, lacking);
  const isRead = (span: Span) =>
    span.type === 'measure' || (span.type === 'period' && span.value.form !== 'unread');
  const asksForFigure = spansOf(question, 'period').length > 0 || question.spans.some(isRead);
  const { blocking } = account(question, { uses: question.spans.filter(isRead) });
  return asksForFigure && blocking.length
    ? refuse(question, blocking, context, lacking)
    : notUnderstood(question, context);
}
