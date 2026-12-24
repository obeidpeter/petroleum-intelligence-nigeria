// Phrases in which a word that is a name elsewhere is none: "two months ago" is not AGO, the short
// form of diesel, and "Mr Okoro" is not Okoro field. A name that is a part of such a
// phrase does not count. One that is the whole phrase, or goes on beyond it, does: "Mrs Ade" is a
// person, and "MRS depot" and "MRS Apapa depot" are not.
//
//   day|days     one of these words
//   *            any one word
//
// Only the taggers of names ask here. A word that is no name any more is looked at like any other,
// so a phrase in this list never makes the assistant ignore a word.
import type { Question } from '../contract.ts';

const otherSenses: readonly string[] = [
  // Time, not diesel
  'moment|moments|minutes|hours|day|days|week|weeks|month|months|year|years|decades|while|long ago',

  // People
  'mr|mrs|miss|ms|dr|prof|professor|chief|alhaji|alhaja|hajiya|engr|pastor|otunba|barrister *',
  'name is *',
  'my|his|her|our|their|your mom',
  'aliko *',
  'i|we|you|they|to|must|can|should|will train * people|staff|workers|drivers|attendants|engineers',

  // Other things that a company makes, and other kinds of plant, station, terminal and field
  'dangote cement|sugar|flour|salt|rice|group|foundation|industries|truck|trucks',
  'sugar|palm|flour|salt|gold|rice|copper refinery|refineries',
  'solar|hydro|hydroelectric|hydropower|nuclear|wind|coal|dam power plant|plants|station|stations',
  'cement|rice|solar|nuclear|water|treatment|recycling|assembly|bottling plant|plants',
  'police|bus|train|railway|radio|fire|tv|television|polling|space station|stations',
  'bus|airport|passenger|container|ferry|cruise|pos|payment|computer terminal|terminals',
  'water|sales|sewage|drug|talent|data|deal|hiring|recruitment pipeline|pipelines',
  'football|playing|sports|magnetic|electric|data|form|text|career|rice|farm field|fields',
  'field of|trip|visit|staff|officer|officers|marshal|marshals|worker|workers',
  'foreign|external|currency|forest|game|nature|cash|bank reserve|reserves',

  // Ordinary words with the name of a company, a term or a unit
  'my|our|your|class|school|university assignment',
  'operator|operators of this|the|your site|website|page|app|tool',
  'mpr rate',
  'risk|decision|confusion|responsibility matrix',
  'the pinnacle of',
  'shell of a|an|the',
  'outer|inner|steel|tank|egg shell',
  'ph of|level|levels|value|values|balance',

  // Grades of crude oil, water, and other places
  'bonny|brass|forcados|escravos|pennington|antan|erha|bonga|agbami|akpo light|blend',
  'qua iboe light|blend',
  'river niger|benue|kaduna|osun|ogun|imo|sokoto|benin|bonny|brass|forcados|escravos',
  'niger|benue|kaduna|osun|ogun|imo|sokoto|benin|bonny|brass|forcados|escravos river|bridge',
  'chad|benue|anambra|sokoto|borno|niger|benin basin|trough|embayment',
  'lake chad',
  'us dollar|dollars|cent|cents',
  'british thermal',
  'in|into french|german|spanish|portuguese|italian|dutch|chinese',
  'the|trans|lower|upper|middle niger',
  'gulf|bight of guinea|benin',
  'the north|south|east|west of|sea',
  'rivers and|or creeks|creek|streams|lakes|swamps|farmland|farmlands|mangroves|fishponds',
  'pollute|pollutes|polluted|polluting|cleaning|dredging rivers',
  'pollution|contamination|dredging|banks|bed of rivers',
  'delta between',
  'plateau rate|phase|period|level|production|output|stage|length',
  'imo rule|rules|regulation|regulations|convention|standard|standards|compliance|2020',
];

type Words = readonly (ReadonlySet<string> | undefined)[];

/** The phrases by each word they can start with. */
const byFirst = new Map<string, Words[]>();
for (const phrase of otherSenses) {
  const words = phrase
    .split(' ')
    .map((word) => (word === '*' ? undefined : new Set(word.split('|'))));
  for (const word of words[0] ?? []) byFirst.set(word, [...(byFirst.get(word) ?? []), words]);
}

interface Range {
  start: number;
  end: number;
}

/** Returns a function that tells whether a name at these words of the question is one. */
export function nameChecker({ tokens }: Question): (name: Range) => boolean {
  const fits = (words: Words, start: number) =>
    words.every((word, index) => {
      const token = tokens[start + index];
      if (!token || (index > 0 && /[,.;:?!]/.test(token.gap))) return false;
      return !word || word.has(token.text);
    });
  const found = tokens.flatMap(({ text }, start) =>
    (byFirst.get(text) ?? [])
      .filter((words) => fits(words, start))
      .map((words): Range => ({ start, end: start + words.length })),
  );
  return (name) =>
    !found.some(
      ({ start, end }) =>
        start <= name.start && name.end <= end && end - start > name.end - name.start,
    );
}
