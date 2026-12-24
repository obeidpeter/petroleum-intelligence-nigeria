// What a question about words asks for: which terms it names, whether it asks what they mean, and
// which words it has besides.
import type { Context, Lexicon, TaggedQuestion, Token } from '../../contract.ts';
import { oncePer } from '../../../shared/once.ts';
import { politeWords } from '../../lexicon/words.ts';
import { breaks } from '../../taggers/phrases.ts';
import { range, spansOf } from '../../taggers/span.ts';
import { namedRecords } from '../named.ts';
import { asksMeaning, mannerOf } from '../passages.ts';

export interface Request {
  question: TaggedQuestion;
  /** The glossary terms that it names, each once, in order. */
  terms: readonly Term[];
  /** "What does X mean", "define X": nothing but the meaning is asked for. */
  isExplicit: boolean;
  /** "What is X": the meaning is asked for, if X is all there is. */
  isWhatIs: boolean;
  /** The words between the asking words and the end of the name: "an overriding royalty interest". */
  phrase: readonly Token[];
  /** The words after it: "on a drilling rig". */
  tail: readonly Token[];
  /** "In oil and gas", "like I am five": what leaves the meaning as it is, by index. */
  sector: ReadonlySet<number>;
}

export interface Term {
  id: string;
  /** As the visitor wrote it. Several names can stand for one term: "FSO and FPSO". */
  surfaces: string[];
  /** Every word that names it, by index. */
  tokens: number[];
}

const asking =
  /^(what|which|who|do|does|did|is|are|be|the|a|an|of|by|you|your|to|me|us|can|could|please|define|definition|describe|explain|meaning|meant|mean|full|form|term|word|and|but|so|really|exactly|kindly|abeg)$/;
/** Words that end the name of a thing. */
const ending =
  /^(like|mean|means|meaning|stand|stands|explained|definition|in|on|under|for|at|and|or|according|please|abeg|to|when|if|that|is|are|do|does|as|per|used|dey)$/;
const joints = /^(and|or|vs|versus)$/;
/** Words that set two terms against each other. */
export const comparing =
  /^(difference|different|differ|differs|same|versus|vs|compare|or|distinguish)$/;

/** The first term with each name. */
const termsByName = oncePer(
  (lexicon: Lexicon) =>
    new Map(
      lexicon
        .entries('term')
        .toReversed()
        .map((entry) => [entry.words.join(' '), entry] as const),
    ),
);

export function read(question: TaggedQuestion, context: Context): Request {
  const { tokens } = question;
  const text = (index: number) => tokens[index]?.text ?? '';
  const sector = new Set([...sectorIn(tokens), ...mannerOf(question)]);
  const terms = new Map<string, Term>();
  const add = (id: string, surface: string, at: readonly number[]) => {
    const known = terms.get(id);
    if (!known) terms.set(id, { id, surfaces: [surface], tokens: [...at] });
    else {
      known.tokens.push(...at);
      if (!known.surfaces.includes(surface)) known.surfaces.push(surface);
    }
  };
  const written = (at: readonly number[]) => at.map((index) => tokens[index]?.surface).join(' ');
  // "Proven vs probable reserves": the last word belongs to both names.
  const termAt = (words: readonly string[]) => termsByName(context.lexicon).get(words.join(' '));
  for (const { index } of tokens.filter((token) => joints.test(token.text)))
    for (const last of [index + 2, index + 3]) {
      const second = tokens.slice(index + 1, last + 1);
      const [one, two] = [
        termAt([text(index - 1), text(last)]),
        termAt(second.map((token) => token.text)),
      ];
      if (!one || !two || one.id === two.id) continue;
      add(one.id, written([index - 1, last]), [index - 1, last]);
      const own = second.map((token) => token.index);
      add(two.id, written(own), own);
    }
  // "The difference between crude oil and condensate": "oil and condensate" is the name of a guide,
  // and hides both terms.
  if (tokens.some(({ text: word }) => /^differ/.test(word)))
    for (const { index } of tokens.filter((token) => joints.test(token.text))) {
      const beside = [3, 2, 1].map((length) => [
        range(index - length, index),
        range(index + 1, index + 1 + length),
      ]);
      const [before, after] = [0, 1].map((side) =>
        beside.map((sides) => sides[side]!).find((own) => termAt(own.map(text))),
      );
      const [one, two] = [before, after].map((own) => own && termAt(own.map(text)));
      if (!before || !after || !one || !two || one.id === two.id) continue;
      add(one.id, written(before), before);
      add(two.id, written(after), after);
    }
  // A depot is a layer of the map and a word of the glossary.
  const inGlossary = spansOf(question, 'entity').filter(({ value }) => value.kind === 'term');
  for (const named of namedRecords(question, context)) {
    const span = inGlossary.find(({ tokens: at }) => at.join() === named.tokens.join()) ?? named;
    if (span.tokens.every((index) => sector.has(index))) continue;
    // An institution has a term too: "what is NUPRC" and "the work of NUPRC".
    const { kind, ids } = span.value;
    const [id, ...others] =
      kind === 'body' ? ids.flatMap((it) => context.lexicon.bodies.get(it)?.term ?? []) : ids;
    if ((kind !== 'term' && kind !== 'body') || id === undefined || others.length) continue;
    add(id, span.surface, span.tokens);
  }

  const start = tokens.findIndex(({ text: word }) => !asking.test(word) && !politeWords.has(word));
  const inName = new Set([...terms.values()].flatMap((term) => term.tokens));
  let end = start < 0 ? 0 : start;
  while (
    start >= 0 &&
    end < tokens.length &&
    (inName.has(end) || (!ending.test(text(end)) && !(end > start && breaks(tokens[end]!.gap))))
  )
    end++;
  return {
    question,
    terms: [...terms.values()],
    isExplicit: asksMeaning(question),
    isWhatIs: tokens.some(
      ({ index, text: word }) =>
        index < start && word === 'what' && /^(is|are)$/.test(text(index + 1)),
    ),
    phrase: start < 0 ? [] : tokens.slice(start, end),
    tail: tokens.slice(end),
    sector,
  };
}

/** "In oil and gas", "for the petroleum industry in Nigeria". */
function sectorIn(tokens: readonly Token[]): ReadonlySet<number> {
  const words = tokens.map(({ text }) => text);
  const found =
    /\b(in|for|within) (the |nigeria |nigerian )*(oil and gas|oil|petroleum|energy)( industry| sector| business| terms)?( in nigeria)?( please)?$/.exec(
      words.join(' '),
    );
  if (!found || !/ and | industry| sector| business| terms/.test(found[0])) return new Set();
  const start = words.length - found[0].split(' ').length;
  return new Set(tokens.slice(start).map(({ index }) => index));
}
