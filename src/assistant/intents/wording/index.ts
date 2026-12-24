// What stands anywhere in the texts of the business routes, by the words that people use: "rebrand a
// station", "short measure". The intents about fees, permits and rules know what their words mean
// and come first. This one knows only that a sentence has them.
import { byId } from '../../../shared/by-id.ts';
import { oncePer } from '../../../shared/once.ts';
import type { Context, Draft, IntentModule, TaggedQuestion } from '../../contract.ts';
import { recordHeadline, capital } from '../../respond/words.ts';
import { prose } from '../../respond/blocks.ts';
import { hasWord, spansOf, wordsOf } from '../../taggers/span.ts';
import { isAboutGoods, inText, textCites, titleFrom, sentencesIn } from '../business.ts';
import { weak } from '../confidence.ts';
import { linesOf, sayFee } from '../fee-lines.ts';
import { partsOf } from '../parts.ts';
import { search, type Passage } from '../passages.ts';
import { asksForFigure, contentQuery, stepFor, takenIn } from '../reply.ts';
import { leansBack, libraryOf, partOfText, type Cite } from '../texts.ts';

const risk = 'Reasons not to start';
/** A record for each permit, fee, step and note, because each has a subject of its own. */
export const textsOfRoutes = libraryOf(({ data }) =>
  data.routes.flatMap((route) => {
    const make = (name: string, text = '', cites: readonly Cite[] = [], role?: 'fee') => ({
      kind: 'route' as const,
      id: route.id,
      aliases: [],
      scope: [route.name, ...route.aliases].join(' ; '),
      name,
      parts: [{ ...partOfText(text, cites), ...(role ? { role } : {}) }],
    });
    return [
      ...route.permits.map(({ title, text, validity = '', cites }) =>
        make(title, [text, validity].filter(Boolean).join(' '), cites),
      ),
      ...linesOf(data)
        .filter((line) => line.route === route)
        .map(({ label, fee, cost: { note = '' } = {} }) =>
          make(
            label,
            fee ? `${capital(label)}: ${sayFee(fee)}. ${note}`.trim() : note,
            fee ? [{ source: fee.table.source, locator: fee.row.locator }] : [],
            'fee',
          ),
        ),
      ...route.steps.map(({ title, text }) => make(title, text)),
      make('Costs', route.costNote),
      ...(route.stopIf ?? []).map((text) => make(risk, text)),
    ];
  }),
);

/** The first sentence of a reason not to start is a condition, and no fact. */
export const isCondition = ({ record, part, text }: Passage): boolean =>
  record.name === risk && part.sentences[0] === text;

const wordedInOnce = oncePer((q: TaggedQuestion) =>
  oncePer((ctx: Context) => search(q, ctx, () => true, textsOfRoutes(ctx))),
);
/** The best sentence of each record. A refusal looks for the closest one again, so it is kept. */
export const wordedIn = (q: TaggedQuestion, ctx: Context): readonly Passage[] =>
  wordedInOnce(q)(ctx);

export default {
  priority: 25,
  // The search goes through every sentence, so it waits until no other intent has an answer.
  score: () => ({
    score: weak,
    reason: 'a text of a route may have the words',
    uses: [],
    loose: true,
  }),
  run: replyTo,
} satisfies IntentModule;

function replyTo(q: TaggedQuestion, ctx: Context): Draft | null {
  if (
    asksForFigure(q) ||
    isAboutGoods(q) ||
    // The texts say what is due and allowed, and not what has happened.
    /^when (was|were|did|has|have)\b/.test(wordsOf(q)) ||
    // What these words limit is no part of the sentence that is found.
    hasWord(q.tokens, /^(both|instead)$/) ||
    spansOf(q, 'measure').some(({ value }) => !value.partial) ||
    // A route tells how to start a business, and nothing about bids for oil blocks.
    hasWord(q.tokens, /^(bids?|bidders?|winners?|blocks?)$/) ||
    // Of two questions one alone may have an answer.
    partsOf(q).length > 1
  )
    return null;
  const passages = wordedIn(q, ctx);
  const [best] = passages;
  const route = byId(ctx.data.routes, best?.record.id);
  if (!best || !route || !stepFor(best, q)) return null;
  const { near, said, titled, missing } = best;
  // Nothing here knows what a word means. So the sentence or its names have all of them, and it
  // has two of them together.
  const has = new Set([...said, ...titled]);
  if (missing.length || has.size < 2 || !near.every((at) => has.has(at))) return null;
  const taken = takenIn(q, best, ctx);
  // "The licence to operate" is a fee for each size, and none of them is the answer.
  const alike = passages.filter(
    ({ record, score }) => record.id === route.id && best.score - score < 0.01,
  );
  if (!taken || isCondition(best) || alike.length > 3) return null;
  const heading = recordHeadline(
    route.name,
    'business route',
    alike.length > 1 ? undefined : inText(best.record.name),
  );
  const text = alike.map((it) => it.text).join(' ');
  const cites = alike.flatMap(({ part }) => part.cites);
  return {
    ...taken,
    kind: 'answer',
    title: (alike.length === 1 && titleFrom(sentencesIn(best.text).at(-1) ?? '')) || heading,
    reading: `${heading}.`,
    query: contentQuery([`route/${route.id}`]),
    blocks: alike.map((it) => prose(capital(it.record.name), withLimits(it))),
    cites: cites.length ? cites : textCites(route, text),
    links: [{ label: `See the business route "${route.name}"`, to: `business/${route.id}` }],
  };
}

/** The text with the sentences after it that lean on it, so that no condition is lost. */
function withLimits({ part: { sentences }, text }: Passage): string {
  const next = sentences.slice(sentences.findLastIndex((it) => text.endsWith(it)) + 1);
  const end = next.findIndex((it) => !leansBack(it));
  return [text, ...next.slice(0, end < 0 ? undefined : end)].join(' ');
}
