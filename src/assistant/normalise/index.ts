import { monthNames } from '../../shared/periods.ts';
import type { Lexicon, Question, Token } from '../contract.ts';
import { measureWords } from '../lexicon/names.ts';
import { reword } from './reword.ts';
import { applySynonyms } from './synonyms.ts';
import { tokenise } from './tokenise.ts';

/** Reads the words of a question: splits it, corrects misspelt words and replaces synonyms. */
export function readQuestion(original: string, lexicon: Lexicon): Question {
  const written = tokenise(original).map(shortForm);
  // A misspelt word is looked up once, however often it occurs.
  const closest = new Map<string, readonly string[]>();
  const lookUp = (word: string) => {
    const found = closest.get(word) ?? lexicon.closest(word);
    closest.set(word, found);
    return found;
  };
  const tokens = reword(
    applySynonyms(written.map((token) => correct(token, written, lexicon, lookUp))),
  );
  return { original, tokens };
}

/** After these a "d" is a letter, and a number is one. */
const beforeLetter = /^(category|cat|class|zone|type|grade|group|and|or|[a-z])$/;
const beforeFor = /^(stands?|deadline|prices?|fees?|licen[cs]es?|costs?|permits?|requirements?)$/;

/** "D price 4 oil", "how 2 start": in messages a letter or a number is a word. */
function shortForm(token: Token, index: number, all: readonly Token[]): Token {
  const [before = '', after] = [all[index - 1]?.text, all[index + 1]];
  // "Less than a million barrels".
  if (token.text === 'a' && /^(million|billion|thousand)$/.test(after?.text ?? ''))
    return { ...token, text: '1', number: 1 };
  const text =
    token.text === 'd' &&
    !/[-/]/.test(token.gap) &&
    after &&
    after.number === undefined &&
    !after.gap
      ? !beforeLetter.test(before) && 'the'
      : token.surface === '4' && beforeFor.test(before) && !unitWords.test(after?.text ?? '')
        ? 'for'
        : token.surface === '2' && /^(how|want|need|going)$/.test(before) && 'to';
  if (!text) return token;
  const word = { ...token, text };
  delete word.number;
  return word;
}
const unitWords = /^(thousand|million|billion|percent|tonnes?|litres?|kg|naira|dollars?)$/;

/** A word that is close to one other word is read as that. Close to several, it stays as it is. */
function correct(
  token: Token,
  all: readonly Token[],
  lexicon: Lexicon,
  lookUp: Lexicon['closest'],
): Token {
  if (token.number !== undefined || lexicon.isKnown(token.text)) return token;
  const candidates = lookUp(token.text).filter(
    (word) => !monthSet.has(word) || mayBeMonth(token, all, lexicon, lookUp),
  );
  // "Wari" may be "warm" or "Warri", and only one of them goes with "refinery".
  const from = Math.max(0, token.index - 2);
  const fitting = candidates.filter((text) => {
    const tokens = all
      .slice(from, token.index + 3)
      .map((it) => (it === token ? { ...it, text } : it));
    return lexicon
      .find({ original: '', tokens }, inNames)
      .some(
        ({ start, end }) =>
          end - start > 1 && start <= token.index - from && end > token.index - from,
      );
  });
  const [read, ...others] = fitting.length ? fitting : candidates;
  if (read === undefined) return token;
  if (others.length) return { ...token, candidates: candidates.map(lexicon.display) };
  return {
    ...token,
    text: read,
    corrected: { written: token.surface, read: lexicon.display(read) },
  };
}

const inNames = ['asset', 'layer', 'measure', 'term'] as const;
const monthSet: ReadonlySet<string> = new Set(monthNames.map((name) => name.toLowerCase()));
const beforeDates =
  /^(in|for|of|since|until|till|by|from|to|and|or|between|during|before|after|on|not|last|this|next|early|mid|late|vs|versus|than|with|against)$/;
/** After a measure and a month: "oil octobr in barrels". */
const afterDates = /^(in|for|and|or|vs|versus|to|than|compared|please|pls)$/;

/**
 * Whether an unknown word stands where a date would. Many names of people are one letter away from
 * a month: "Hello Jule, ..." must not ask for July. So the word has to follow a preposition, stand
 * beside a year or a day, or open or close a question about a measure: "gas production agust".
 */
function mayBeMonth(
  { index }: Token,
  all: readonly Token[],
  lexicon: Lexicon,
  lookUp: Lexicon['closest'],
): boolean {
  const endsPart = (at: number) => !all[at] || /[,.;:?!]/.test(all[at].gap);
  const [before, after] = [
    endsPart(index) ? undefined : all[index - 1],
    endsPart(index + 1) ? undefined : all[index + 1],
  ];
  const isDate = (word: Token | undefined) =>
    word?.number !== undefined &&
    (word.number <= 31 || (word.number >= 1900 && word.number < 2100));
  const names = measureWords(lexicon);
  // "Prodution ocotber": the word for the figure may be misspelt as well.
  const isMeasure = (word: Token | undefined) =>
    word !== undefined &&
    (names.has(word.text) ||
      (!lexicon.isKnown(word.text) && lookUp(word.text).some((read) => names.has(read))));
  if (isDate(before) || isDate(after)) return true;
  if (before && beforeDates.test(before.text)) return true;
  // "June, Agust and October".
  if ([all[index - 1], all[index + 1]].some((word) => monthSet.has(word?.text ?? ''))) return true;
  if (isMeasure(before) && (!after || afterDates.test(after.text))) return true;
  return isMeasure(after) && !before;
}
