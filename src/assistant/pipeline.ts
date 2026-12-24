import { listMeasures } from '../shared/measures.ts';
import { oncePer } from '../shared/once.ts';
import type { SiteData } from '../shared/types.ts';
import { withDoubt } from './account/doubt.ts';
import { account } from './account/index.ts';
import { askWhichWord, notUnderstood, refuse } from './account/refuse.ts';
import type {
  AskResponse,
  Context,
  Draft,
  IntentModule,
  Option,
  ParsedQuery,
  Role,
  Span,
  SpanType,
  Tagger,
  TaggedQuestion,
} from './contract.ts';
import { viewOf } from './engine/index.ts';
import { arbitrate, rankIntents, type Candidate, type Verdict } from './intents/arbitrate.ts';
import { withoutAsides } from './intents/asides.ts';
import { withOlder } from './taggers/older.ts';
import intentFolders from './intents/index.gen.ts';
import { afterStatement, firstOf, halvesOf, leftOut, notRead } from './intents/parts.ts';
import { prose } from './respond/blocks.ts';
import { figureNamed } from './intents/reply.ts';
import { buildLexicon } from './lexicon/index.ts';
import { readQuestion } from './normalise/index.ts';
import { notCounted } from './respond/earlier.ts';
import { respond } from './respond/index.ts';
import { listOf } from './respond/words.ts';
import taggerFolders from './taggers/index.gen.ts';
import { tag } from './taggers/resolve.ts';
import { spansOf, hasWord } from './taggers/span.ts';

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
  let ctx = contexts.get(key);
  if (!ctx) {
    // Yesterday's is of no use any more.
    if (contexts.size > 3) contexts.clear();
    ctx = { data, now, role, lexicon, measures };
    contexts.set(key, ctx);
  }
  return ctx;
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

export function readAndTag(text: string, ctx: Context): TaggedQuestion {
  const q = readQuestion(text, ctx.lexicon);
  return { ...q, spans: tag(q, taggers, ctx) };
}

export function trace(
  text: string,
  ctx: Context,
  { intents = allIntents }: TraceOptions = {},
): Trace {
  const readOwn = (own: string) => withOlder(readAndTag(own, ctx), ctx);
  const read = (own: string, q = readOwn(own)) => {
    const candidates = rankIntents(intents, q, ctx);
    return { q, candidates, verdict: arbitrate(candidates, q, ctx) };
  };
  /** Whether a question leads to a reply that takes every word of it into account. */
  const works = (option: Option) => {
    const kind = read(option.question).verdict.draft?.kind;
    return kind === 'answer' || kind === 'not_covered';
  };

  /** "What was oil production in March, and can I export it?" The rest is named as not answered. */
  const firstAlone = (q: TaggedQuestion): Draft | undefined => {
    const { first, others = [] } = firstOf(q) ?? {};
    // Each of the others is read as well, and with more of them that takes too long.
    if (others.length > 6) return undefined;
    // "How much was crude, and how much was condensate by Shell": the last words may be about both.
    const mayBeAboutBoth = (other: string) => {
      const { q: tagged, verdict: own } = read(other);
      const isAboutFigures =
        tagged.spans.some(({ type }) => figureSpans.has(type)) ||
        hasWord(tagged.tokens, /^(each|those|these|them)$/);
      const isAnswered = own.draft?.kind === 'answer' && own.draft.query.measures.length > 0;
      return isAboutFigures && !isAnswered;
    };
    const draft = first && read(first).verdict.draft;
    return draft &&
      draft.kind === 'answer' &&
      !(draft.query.measures[0] && others.some(mayBeAboutBoth))
      ? { ...draft, blocks: [leftOut(others), ...(draft.blocks ?? [])] }
      : undefined;
  };

  /** "I am a student. How much gas was flared in 2025?" Only the question is read. */
  const questionAlone = (q: TaggedQuestion): Draft | undefined => {
    const { said, question, isOnBusiness } = afterStatement(q) ?? {};
    const draft = question ? read(question).verdict.draft : undefined;
    const isFigure = (draft?.query.measures.length ?? 0) > 0;
    // "No figure for June 2026" is about the question as well. After "I have a depot", how long a
    // licence lasts is a question about the depot.
    const isAbout =
      (draft?.kind === 'answer' && (isFigure || !isOnBusiness)) ||
      (draft?.kind === 'not_covered' && isFigure);
    return draft && isAbout
      ? {
          ...draft,
          blocks: [
            ...(draft.blocks ?? []),
            prose('Left aside', `"${said}" stands before the question and was not read.`),
          ],
        }
      : undefined;
  };

  /** "Crude exports and crude production in october": the half that the site has, and the other named. */
  const oneHalf = (q: TaggedQuestion): Draft | undefined => {
    for (const { own, dated, other } of halvesOf(q)) {
      const { draft } = read(dated ?? own).verdict;
      if (draft?.kind !== 'answer' || !draft.query.measures.length) continue;
      const rest = read(other).verdict.draft;
      if (rest?.kind === 'answer' || rest?.kind === 'not_covered')
        return { ...draft, blocks: [leftOut([other]), ...(draft.blocks ?? [])] };
    }
    return undefined;
  };

  /** The reply to a message, and how it came about. */
  const settle = (message: string, tagged?: TaggedQuestion) => {
    const { q, candidates, verdict } = read(message, tagged);
    const reasons = spansOf(q, 'period').flatMap(({ value }) =>
      'because' in value ? (value.because ?? []) : [],
    );
    const tried = verdict.draft ?? askWhichWord(q);
    const options = tried?.options?.filter(works) ?? [];
    const isOpen = tried?.kind === 'clarify' && options.length < 2;
    // A request for what is not public gets no answer to any part of it. A text that has the words
    // of "how much does it cost, and how long does it take" need not give the amount.
    const isWhole =
      tried?.kind === 'not_covered'
        ? tried.query.intent === 'restricted'
        : tried?.query.intent !== 'content' || !hasWord(q.tokens, /^(much|cost|fee)s?$/);
    const isAnswered = Boolean(tried && !isOpen && isWhole);
    const isAboutFigures = (tried?.query.measures.length ?? 0) > 0;
    const mayBeHalf =
      !isAboutFigures && tried?.query.intent !== 'restricted' && spansOf(q, 'measure').length > 0;
    const alone =
      (isAnswered ? undefined : (firstAlone(q) ?? questionAlone(q))) ??
      (mayBeHalf ? oneHalf(q) : undefined);
    const { stopped } = verdict;
    const doubtful =
      stopped && !tried && !alone
        ? withDoubt(q, { ...stopped, score: stopped.candidate.score.score })
        : undefined;
    const draft =
      alone ??
      doubtful ??
      (tried && !isOpen
        ? { ...tried, ...(tried.options ? { options } : {}) }
        : withoutAnswer(q, verdict, ctx));
    return {
      question: q,
      candidates,
      verdict,
      isSettled: isAnswered || (alone ?? doubtful) !== undefined,
      draft: { ...draft, reading: [draft.reading, ...reasons].join(' ') },
      notUsed: alone ? [] : verdict.notUsed,
      dropped: (verdict.draft?.options ?? []).filter((option) => !options.includes(option)),
    };
  };

  /** "How many rigs were active in March? Asking for a friend." The remark is left aside. */
  const tagged = readOwn(text);
  const aside = withoutAsides(tagged, ctx);
  const inner = aside && settle(aside.question);
  // Within a sentence, "for a report" says what a figure or a meaning is for, but it says which fee
  // or which licence is asked for.
  const isClear = (query: ParsedQuery) =>
    query.measures.length > 0 ||
    /^(glossary|asset|state)$/.test(query.intent) ||
    (!aside?.isStatement && (!aside?.isInside || query.intent === 'meta'));
  const isWithout = inner?.isSettled && isClear(inner.draft.query);
  const own = isWithout ? undefined : settle(text, tagged);
  const { draft, notUsed, ...rest } = own ?? inner!;
  const { said, asked } = isWithout ? aside! : { said: [], asked: [] };
  const leftAside = `${listOf(said.map((words) => `"${words}"`))} ${said.length > 1 ? 'were' : 'was'} not read as part of the question.`;
  const earlier = notCounted(rest.question, draft, ctx);
  const blocks = [
    ...(asked.length ? [notRead(asked)] : []),
    ...(earlier ? [earlier] : []),
    ...(draft.blocks ?? []),
    ...(said.length ? [prose('Left aside', leftAside)] : []),
  ];
  return {
    question: tagged,
    candidates: rest.candidates,
    verdict: rest.verdict,
    response: respond(
      { ...draft, blocks },
      { corrections: tagged.tokens.flatMap(({ corrected }) => corrected ?? []), notUsed },
      ctx,
    ),
    dropped: rest.dropped,
  };
}

/**
 * A question that names a measure or a time asks for a figure. The refusal then says what stood in
 * the way, even when no intent wanted the question.
 */
function withoutAnswer(q: TaggedQuestion, { stopped }: Verdict, ctx: Context): Draft {
  const lacking = figureNamed(q);
  if (stopped) return refuse(q, stopped.account.blocking, ctx, lacking);
  const isRead = (span: Span) =>
    span.type === 'measure' || (span.type === 'period' && span.value.form !== 'unread');
  const asksForFigure = spansOf(q, 'period').length > 0 || q.spans.some(isRead);
  const { blocking } = account(q, { uses: q.spans.filter(isRead) });
  return asksForFigure && blocking.length
    ? refuse(q, blocking, ctx, lacking)
    : notUnderstood(q, ctx);
}
