// "What is X", "meaning of X", "X explained": the definition, when X is all that the question names.
import type { Context, Token } from '../../contract.ts';
import { listOf, recordHeadline } from '../../respond/words.ts';
import { spansOf } from '../../taggers/span.ts';
import type { Entity } from '../../../shared/types.ts';
import { confidence } from '../confidence.ts';
import { saysSomething } from '../text-words.ts';
import type { Reply } from '../reply.ts';
import { answerFrom, entryOf, termOf } from './entry.ts';
import type { Request } from './read.ts';

export function defineReply(request: Request, context: Context): Reply | undefined {
  const { question, terms, isExplicit, isWhatIs, phrase, tail, sector } = request;
  const { tokens, spans } = question;
  const entries = terms.flatMap(({ id }) => termOf(id, context) ?? []);
  const [term, ...others] = entries;
  if (!term || entries.length !== terms.length) return undefined;
  const inName = new Set(terms.flatMap((it) => it.tokens));
  const says = ({ index, text }: { index: number; text: string }) =>
    !inName.has(index) && !sector.has(index) && saysSomething({ text });
  // "What is the API gravity of Bonny Light" asks for a value, and not for two meanings.
  if (others.length && !isListOf(request)) return undefined;
  /** "Condensate production" is the name of a figure, and its meaning is that of condensate. */
  const inFigure = new Set(
    spansOf(question, 'measure')
      .filter(({ tokens: at }) => isExplicit && at.some((index) => inName.has(index)))
      .flatMap((span) => span.tokens),
  );
  /** "Is NMDPRA a government agency": the definition says what it is. */
  const isKind =
    /^(is|are)$/.test(tokens[0]?.text ?? '') &&
    terms[0]?.tokens[0] === 1 &&
    [...phrase, ...tail].some(({ text }) => kindWords.test(text));
  /** "Overriding" in "an overriding royalty interest": then the name is that of something else. */
  const isOther = (token: Token) =>
    says(token) &&
    !fillers.test(token.text) &&
    !(isKind && kindWords.test(token.text)) &&
    !inFigure.has(token.index);
  if (phrase.some(isOther)) return undefined;
  const more = tail.filter((token) => says(token) && !(isKind && kindWords.test(token.text)));
  const isBare =
    !more.length &&
    tokens.every((token) => inName.has(token.index) || isKind || !asksMore.test(token.text));
  if (!isExplicit && !(isWhatIs && !more.length) && !isBare) return undefined;
  const asked = spansOf(question, 'question').filter(
    ({ value }) => value.word !== 'meaning' && !(isExplicit && value.word === 'which'),
  );
  if (asked.some((span) => !span.optional)) return undefined;
  const isIn = (at: readonly number[]) =>
    at.every((index) => inName.has(index) || sector.has(index));
  const isElsewhere = spans.some(
    ({ type, value, tokens: at }) =>
      !isIn(at) &&
      (type === 'period' ||
        type === 'operation' ||
        type === 'topic' ||
        (type === 'place' && value.id !== 'nigeria') ||
        (type === 'entity' && /^(route|asset|block|table)$/.test(value.kind))),
  );
  if (isElsewhere) return undefined;
  const title = listOf(entries.map((entry) => entry.term));
  return {
    score: isExplicit || isWhatIs || isKind ? confidence.certain : confidence.possible,
    reason: `the question asks for the meaning of "${title}"`,
    uses: spans.filter(
      (span) =>
        !span.optional &&
        (isIn(span.tokens) || span.type === 'question' || span.type === 'measure'),
    ),
    words: tokens.filter((token) => !says(token) || !isOther(token)).map(({ index }) => index),
    loose: true,
    draft: answerFrom(entries, 'define', context, {
      title,
      reading: `${recordHeadline(title, others.length ? 'glossary terms' : 'glossary term')}.`,
      blocks: others.length
        ? entries.flatMap((entry) => entryOf(entry))
        : withName(term, terms[0]!.surfaces[0]!),
    }),
  };
}

/** "Explain upstream, midstream and downstream": names with nothing but commas and "and" between. */
function isListOf({ question: { tokens }, terms }: Request): boolean {
  const at = terms.flatMap((term) => term.tokens).sort((a, b) => a - b);
  const names = new Set(at);
  return tokens
    .slice(at[0], (at.at(-1) ?? 0) + 1)
    .every(({ index, text }) => names.has(index) || /^(and|or|the|a|an)$/.test(text));
}

/** "E10" is an example of blending, so the example comes first. */
function withName(term: Entity.Term, surface: string) {
  const blocks = entryOf(term, 'Definition');
  const has = (text = '') => text.toLowerCase().includes(surface.toLowerCase());
  return has(term.example) && !has(term.definition) && !has(term.term) ? blocks.reverse() : blocks;
}

/** Words beside a name that leave its meaning as it is: "the downstream sector", "NCEC certificate". */
const fillers =
  /^(full|short|name|sector|industry|business|certificate|thing|term|word|number|unit|activity|activities|operations|work|job|role|purpose|function|functions|duties|use|do|does)$/;
/** What an institution can be. */
const kindWords =
  /^(government|federal|state|public|private|agency|body|regulator|commission|company)$/;
/** A bare name with one of these is a question about something else. */
const asksMore = /^(how|who|when|where|why|which|can|do|does|did|is|are|must|should|need)$/;
