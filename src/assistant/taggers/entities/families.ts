// Map records that are named by a part of their name: "Rainoil depot", "depot Warri Matrix",
// "pipeline from Ajaokuta to Kano". Several records can fit such words. All of them are reported
// then, and nothing is chosen for the visitor.
import { oncePer } from '../../../shared/once.ts';
import type { Context, Question } from '../../contract.ts';
import { commonWords } from '../../lexicon/common-words.ts';
import { fillerWords } from '../../lexicon/filler.ts';
import { asDigit } from '../../lexicon/forms.ts';
import { splitName } from '../../lexicon/names.ts';
import { rootOf } from '../../lexicon/roots.ts';
import { townsOf } from '../../lexicon/towns.ts';
import { linkingWords, operationWords, smallWords, timeWords } from '../../lexicon/words.ts';
import { range } from '../span.ts';

export interface Family {
  ids: string[];
  /** The indexes of the words that name them. There can be gaps between them. */
  tokens: number[];
}

interface Known {
  id: string;
  layer: string;
  /** The words of its names, and of the towns it is in or near. */
  words: Set<string>;
  /** The words of the company that runs it. */
  operator: ReadonlySet<string>;
  /** Its whole names. */
  names: string[][];
  /** Words that stand side by side in its names and towns: "port harcourt". */
  pairs: Set<string>;
}

const pairsIn = (name: readonly string[]) =>
  name.slice(1).map((word, index) => `${name[index]} ${word}`);

/** What kind of thing is meant, beside the names of the layers: "plant" can be in several. */
const typeWords = new Set('plant station facility project terminal depot field'.split(' '));
/** Words in names that tell what a thing is like, and not which one it is. */
const describing = `
company corporation limited ltd plc independent integrated generation ipp expansion installation
gathering handling onshore offshore deepwater trains thermal steam emergency gtl flng spur line
creek sea hub ex cpf ap system network
`;
/** These may stand between the two ends of a pipeline. */
const joiner = /^(from|to|between|and|through|via)$/;

/** How far from the type the words of a name are looked for. No name is longer. */
const longestRun = 12;

/** "Refineries" as "refinery", and "II" as "2". */
const comparable = (word: string) => asDigit(rootOf(word));
const comparableWords = (name: string) => splitName(name).map(comparable);

const everydayWords = new Set([
  ...commonWords,
  ...smallWords,
  ...linkingWords,
  ...timeWords,
  ...operationWords,
  ...comparableWords(describing.trim()),
]);

/** What the names and places of the map records have in them. */
const prepare = oncePer(({ data, lexicon }: Context) => {
  const towns = [...townsOf(data).values()].map(({ names }) => (names[0] ?? []).map(comparable));
  const stateWords = new Set(data.states.flatMap(({ name }) => comparableWords(name)));
  for (const word of towns.flat()) stateWords.delete(word);
  /** Words that tell one record from another even if a glossary term has them: "butane". */
  const telling = new Set([...stateWords, ...towns.flat()]);

  const records = new Map<string, Known>();
  for (const { id, layer, operator = '', geography } of data.assets) {
    const place = comparableWords(geography);
    const near = towns.filter((words) => words.every((word) => place.includes(word)));
    const company = comparableWords(operator);
    if (company[0]) telling.add(company[0]);
    records.set(id, {
      id,
      layer,
      words: new Set(near.flat()),
      operator: new Set(company),
      names: [],
      pairs: new Set(near.flatMap(pairsIn)),
    });
  }
  for (const { id, words, by } of lexicon.entries('asset')) {
    const known = records.get(id);
    const own = words.map(comparable);
    for (const word of own) known?.words.add(word);
    for (const pair of pairsIn(own)) known?.pairs.add(pair);
    if (by !== 'short') known?.names.push(own);
  }
  const ordinary = new Set([
    ...fillerWords,
    ...(['layer', 'term', 'route'] as const).flatMap((kind) =>
      lexicon.entries(kind).flatMap(({ words }) => words.map(rootOf)),
    ),
  ]);
  return {
    records: [...records.values()],
    /** Whether a word can tell which record is meant. */
    isTelling: (word: string) =>
      !/^\d*$/.test(word) && !everydayWords.has(word) && (telling.has(word) || !ordinary.has(word)),
    /** The name of a state tells where things are, unless it is a part of a whole name. */
    isState: (word: string) => stateWords.has(word),
  };
});

/** Words side by side that fit at least one record of the right kind. */
interface Run {
  /** The first word, and the one after the last. */
  start: number;
  end: number;
  fits: readonly Known[];
  /** The indexes of the words that tell which record is meant. */
  told: readonly number[];
}

export function familiesIn(question: Question, context: Context): Family[] {
  const { tokens } = question;
  const { lexicon } = context;
  const types = typesIn(question, context);
  if (!types.length) return [];
  const { records, isTelling, isState } = prepare(context);
  const words = tokens.map((token) => comparable(token.text));
  const isApart = (index: number) => /[,.;:?!]/.test(tokens[index]?.gap ?? '');

  return types.flatMap(({ start, end, layers }): Family[] => {
    const type = words.slice(start, end);
    const ofType = records.filter(
      ({ layer, words: own }) => layers.includes(layer) || type.every((word) => own.has(word)),
    );
    const isPipeline = type.includes('pipeline');
    const isPlural = words[end - 1] !== tokens[end - 1]?.text;

    /** Goes on from a run, word by word, as long as a record fits. */
    const extend = (run: Run, step: 1 | -1): Run => {
      let { fits, told, start: from, end: to } = run;
      const origin = step > 0 ? to : from - 1;
      for (let at = origin; Math.abs(at - origin) < longestRun; at += step) {
        const word = words[at];
        // The sign between two words belongs to the second one. A list goes on after a comma.
        const isFirst = from === to;
        if (word === undefined || (!isFirst && isApart(step > 0 ? at : at + 1))) break;
        if (isTelling(word) || /^\d+$/.test(word)) {
          const next = fits.filter(
            ({ words: own, operator }) => own.has(word) || operator.has(word),
          );
          if (!next.length) break;
          fits = next;
          if (/^\d+$/.test(word)) {
            if (!told.length && step > 0) break;
          } else told = [...told, at];
          if (step > 0) to = at + 1;
          else from = at;
        } else if (isPipeline && joiner.test(word)) continue;
        else if (smallWords.has(word) || !fits.some(({ words: own }) => own.has(word))) break;
        // "Port" in "Port Harcourt" goes with the word beside it.
        else {
          const pair = step > 0 ? `${words[at - 1]} ${word}` : `${word} ${words[at + 1]}`;
          if (!fits.some(({ pairs }) => pairs.has(pair))) continue;
          if (step > 0) to = at + 1;
          else from = at;
        }
      }
      return { start: from, end: to, fits, told };
    };

    /** The records that a run names, or none. */
    const namedBy = (run: Run, isListed: boolean): readonly Known[] => {
      const own = words.slice(run.start, run.end);
      const { told } = run;
      const [first] = told;
      if (first === undefined) return [];
      // "Pipeline to Kaduna" names a place. "Pipeline from Escravos to Lagos" names a pipeline.
      if (own.some((word) => joiner.test(word)) && isPipeline && told.length < 2) return [];
      // The company alone does not do: not every record says who runs it.
      if (!told.some((at) => run.fits.some((item) => item.words.has(words[at] as string))))
        return [];
      const before = tokens[run.start - 1];
      // "Bovas Ibafon depot" is not the depot in Ibafon that is known here.
      if (before && !isApart(run.start) && !lexicon.isKnown(before.text)) return [];
      const every = new Set([...own, ...type]);
      const whole = run.fits.filter(({ names }) =>
        names.some(
          (name) =>
            name.includes(type.at(-1) as string) &&
            name.every((word) => every.has(word)) &&
            told.every((at) => name.includes(words[at] as string)),
        ),
      );
      const isOne = !isPlural || isListed;
      if (told.every((at) => isState(words[at] as string))) return isOne ? whole : [];
      return isOne && whole.length ? whole : run.fits;
    };

    const first = extend(extend({ start, end, fits: ofType, told: [] }, -1), 1);
    // "Warri and Kaduna refineries": the last word goes with each name in the list.
    const listed: Run[] = [];
    for (let run = first; isPlural && run.told.length;) {
      const at = /^(and|or)$/.test(tokens[run.start - 1]?.text ?? '')
        ? run.start - 1
        : tokens[run.start]?.gap.includes(',')
          ? run.start
          : 0;
      if (at < 1) break;
      run = extend({ start: at, end: at, fits: ofType, told: [] }, -1);
      if (!run.told.length) break;
      listed.push({ ...run, end: Math.max(...run.told) + 1 });
    }
    const isList = [first, ...listed].some(
      ({ told }) => listed.length > 0 && !told.every((at) => isState(words[at] as string)),
    );
    return [first, ...listed].flatMap((run): Family[] => {
      const fits = namedBy(run, isList);
      if (!fits.length) return [];
      const own = range(run.start, run.end);
      return [isList ? { ids: idsOf(fits), tokens: own } : settled(fits, own)];
    });
  });

  /** Another word of the question may tell which one: "which Rainoil depot is in Oghara". */
  function settled(all: readonly Known[], own: readonly number[]): Family {
    let fits = all;
    const further: number[] = [];
    words.forEach((word, at) => {
      if (fits.length < 2 || own.includes(at) || !isTelling(word)) return;
      const next = fits.filter((item) => item.words.has(word));
      if (!next.length || next.length === fits.length) return;
      fits = next;
      further.push(at);
    });
    return { ids: idsOf(fits), tokens: [...own, ...further] };
  }
}

const idsOf = (records: readonly Known[]) => records.map(({ id }) => id);

interface Type {
  start: number;
  end: number;
  layers: readonly string[];
}

/** The words that say what kind of thing is meant: "power station", "depots", "plant". */
function typesIn(question: Question, { lexicon }: Context): Type[] {
  const types: Type[] = [];
  for (const { start, end, entries } of lexicon.find(question, ['layer']))
    if (!types.some((type) => type.start < end && start < type.end))
      types.push({ start, end, layers: entries.map(({ id }) => id) });
  question.tokens.forEach(({ text }, at) => {
    if (typeWords.has(rootOf(text)) && !types.some(({ start, end }) => start <= at && at < end))
      types.push({ start: at, end: at + 1, layers: [] });
  });
  return types;
}
