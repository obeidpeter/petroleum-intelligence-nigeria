// A sentence of the question as the patterns in subjects.ts see it: its words, and a mark for what a
// name is the name of. "Did Shell produce more at Bonga?" is " did shell <company> produce more at
// <field> ". A record on the map has only the mark, because the words in its name ask for nothing:
// "Bonny export terminal", "Agbami floating production vessel".
import { monthNames } from '../../../shared/periods.ts';
import { oncePer } from '../../../shared/once.ts';
import type { SiteData } from '../../../shared/types.ts';
import type { Context, Question, Span, Token } from '../../contract.ts';
import { otherNames } from '../../lexicon/common-words.ts';
import { splitName } from '../../lexicon/names.ts';
import { smallWords, timeWords } from '../../lexicon/words.ts';
import placeTag from '../places/index.ts';
import { range } from '../span.ts';

export interface Sentence {
  text: string;
  /** For each character of the text, the tokens that its word or mark stands for. */
  tokens: readonly (readonly number[])[];
}

/** A name in the question and the marks for it. */
interface Marked {
  start: number;
  end: number;
  marks: readonly string[];
  /** Its words are left out. */
  isRecord?: true;
}

/**
 * The question in sentences. A comma does not end one: "production fell in October, how come?" In
 * "the price of petrol, and what was oil production in June?" the second question starts at "and".
 */
export function readSentences(question: Question, context: Context): Sentence[] {
  const names = findNames(question, context);
  const sentences: { text: string; tokens: (readonly number[])[] }[] = [];
  const { tokens } = question;
  const ends = (at: number) =>
    !tokens[at] ||
    endsSentence(tokens[at]) ||
    (tokens[at].text === 'and' && /^(what|how)$/.test(tokens[at + 1]?.text ?? ''));
  for (const { index, text } of tokens) {
    // "Why?" and "What drove it?" belong to the sentence before.
    const isShort = [1, 2, 3].some((length) => ends(index + length));
    if (!sentences.length || (ends(index) && !isShort)) sentences.push({ text: ' ', tokens: [[]] });
    const sentence = sentences.at(-1) as (typeof sentences)[number];
    const add = (word: string, tokens: readonly number[]) => {
      sentence.text += `${word} `;
      for (let count = 0; count <= word.length; count++) sentence.tokens.push(tokens);
    };
    if (!names.some((name) => name.isRecord && name.start <= index && index < name.end))
      add(formless(text), [index]);
    for (const { start, end, marks } of names)
      if (end === index + 1) for (const mark of marks) add(`<${mark}>`, range(start, end));
  }
  return sentences;
}

/**
 * A word without its endings, so that "produces", "produced" and "producing" are one. What is left
 * need not be a word. Only for comparing.
 */
export function formless(word: string): string {
  if (word.length < 4) return word;
  const single = /(?:ss|us|is)$/.test(word)
    ? word
    : word.replace(/ies$/, 'y').replace(/(?<=o)es$|s$/, '');
  if (smallWords.has(single)) return single;
  return single
    .replace(/(?<=\w{3})(?:ed|ing)$/, '')
    .replace(/(?<=\w{3})e$/, '')
    .replace(/([^aeiou])\1$/, '$1')
    .replace(/(?<=\w{3})y$/, 'i');
}

/** Whether a sentence ends before this word. */
const endsSentence = (token: Token | undefined) => /[.;?!]/.test(token?.gap ?? '');

function findNames(question: Question, context: Context): Marked[] {
  const { tokens } = question;
  const { layers, companies, mapped } = knownNames(context.data);
  const { bodies } = context.lexicon;
  const assets = context.lexicon.find(question, ['asset']).map(({ start, end, entries }) => ({
    start,
    end,
    marks: [...new Set(entries.map(({ id }) => layers.get(id) ?? ''))],
    isRecord: true as const,
  }));
  const found: Marked[] = assets.filter(
    (asset) => !assets.some((other) => other !== asset && contains(other, asset)),
  );
  for (const { start, end, value } of placeTag.tag(question, context) as Span<'place'>[])
    if (!found.some((asset) => contains(asset, { start, end })))
      found.push({ start, end, marks: [value.kind === 'country' ? 'country' : 'area'] });
  for (const { start, end, entries } of context.lexicon.find(question, ['body']))
    if (entries.some(({ id, by }) => by !== 'id' && bodies.get(id)?.term && id !== 'nnpc'))
      found.push({ start, end, marks: ['regulator'] });

  tokens.forEach((token, start) => {
    const isYear = token.number !== undefined && /^(?:19|20)\d\d$/.test(token.text);
    if (isYear || monthForms.has(token.text))
      found.push({ start, end: start + 1, marks: [isYear ? 'year' : 'month'] });
    const words = tokens.slice(start, start + 4).map(({ text }) => text);
    const last = words.findLastIndex((_, at) => companies.has(words.slice(0, at + 1).join(' ')));
    // "Total's production" is that of a company, and "total production" is not.
    const isTotal = token.text === 'total' && token.possessive;
    if (last >= 0 || isTotal)
      found.push({ start, end: start + Math.max(last, 0) + 1, marks: ['company'] });
    if (/^(oml|opl|pml|ppl)$/.test(token.text) && tokens[start + 1]?.number !== undefined) {
      const mark = mapped.has(words.slice(0, 2).join(' ')) ? 'mapped' : 'licence';
      found.push({ start, end: start + 2, marks: [mark] });
    }
  });
  for (const { index } of tokens.filter((_, at) => isUnknownName(tokens, at, context)))
    if (!found.some((name) => contains(name, { start: index, end: index + 1 })))
      found.push({ start: index, end: index + 1, marks: ['name'] });
  return found;
}

const contains = (a: Pick<Marked, 'start' | 'end'>, b: Pick<Marked, 'start' | 'end'>) =>
  a.start <= b.start && b.end <= a.end;

/** "Ibafon" in "is Ibafon depot open", or a word with a capital that is in the name of no record. */
function isUnknownName(tokens: readonly Token[], at: number, { lexicon }: Context): boolean {
  const token = tokens[at] as Token;
  const { text, number } = token;
  if (number !== undefined || text.length < 3 || timeWords.has(text) || smallWords.has(text))
    return false;
  if (!lexicon.isKnown(text)) return true;
  // In "Is The Gas Plant Open" the capitals say nothing.
  const others = tokens.slice(1);
  return (
    at > 0 &&
    !endsSentence(token) &&
    hasCapital(token) &&
    others.filter(hasCapital).length * 2 <= others.length &&
    !nameWords(lexicon).has(text)
  );
}

/** "Ibafon", but not "NNPC". */
const hasCapital = ({ surface }: Token) => /^\p{Lu}.*\p{Ll}/u.test(surface);

/** The words of names that are made of ordinary words, such as terms: "OPEC", "Act". */
const nameWords = oncePer(
  (lexicon: Context['lexicon']) =>
    new Set(
      (['term', 'layer', 'route', 'guide', 'body'] as const).flatMap((kind) =>
        lexicon.entries(kind).flatMap(({ words }) => words),
      ),
    ),
);

const monthForms = new Set(
  monthNames.flatMap((name) => [name.toLowerCase(), name.slice(0, 3).toLowerCase()]),
).add('sept');

/** Names of companies that are not in the data in the form that people use. */
const shortNames = ['nnpc', 'nnpcl', 'npdc', 'nepl', 'snepco', 'esso', 'total e and p'];

/** What is on the map, how people call the companies there, and the licences it names. */
const knownNames = oncePer((data: SiteData) => {
  // The people of Niger are in that list too.
  const others = otherNames.filter((name) => !name.startsWith('nig'));
  const companies = new Set([...shortNames, ...others]);
  const layers = new Map<string, string>();
  const mapped = new Set<string>();
  for (const { id, layer, operator, description } of data.assets) {
    layers.set(id, /^(processing|lng|cng)$/.test(layer) ? 'plant' : layer);
    if (!operator) continue;
    for (const [name] of description.toLowerCase().matchAll(/\b[op][mp]l \d+/g)) mapped.add(name);
    // "First" and "Universal" are no names without the word after them.
    if (layer === 'field') companies.add(splitName(operator).slice(0, 2).join(' '));
  }
  return { layers, companies, mapped };
});
