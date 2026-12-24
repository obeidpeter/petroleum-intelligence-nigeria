// The measures that a reader can choose, each with its meaning in a line.
import { inputsOf } from '../../../shared/measures.ts';
import { oncePer } from '../../../shared/once.ts';
import { hasFigure, shownMeasures, type ShownMeasure } from '../../../shared/shown.ts';
import type { Site } from '../../lib/site.ts';
import { firstSentence } from '../../lib/text.ts';

export interface Choice {
  id: string;
  name: string;
  shortName: string;
  group: string;
  /** Other words for it, in one text, for the field that finds a measure. */
  words: string;
  /** What it means, in one sentence. */
  about: string;
  unit: string;
  /** The first and the newest month with a figure. */
  first: string;
  last: string;
  /**
   * The series that this site works it out from. Absent for a series of a publisher, which has
   * files of its own.
   */
  from?: readonly string[];
  /** What the glossary explains about it: the thing that is measured, and the unit. */
  terms: readonly { id: string; term: string }[];
}

/** Every measure that has a figure, group by group. */
export const choicesOf = oncePer((site: Site): readonly Choice[] => {
  const measures = shownMeasures(site);
  /** The series behind a measure. A share of condensate goes back to oil and to crude oil. */
  const seriesBehind = (measure: ShownMeasure): string[] =>
    measure.formula
      ? inputsOf(measure.formula).flatMap((id) => {
          const input = measures.get(id);
          return input ? seriesBehind(input) : [];
        })
      : [measure.id];
  const entries = new Map(
    site.glossary.flatMap(({ id, term, aliases }) =>
      [term, ...aliases].map((word) => [word.toLowerCase(), { id, term }]),
    ),
  );
  /** The entry with one of these names. */
  const entryFor = (words: readonly string[]) => {
    const word = words.find((other) => entries.has(other.toLowerCase()));
    return entries.get(word?.toLowerCase() ?? '') ?? [];
  };
  const choices = [...measures.values()].flatMap((measure): Choice[] => {
    const { id, name, shortName, aliases, group, description, unit, months, formula } = measure;
    const figures = months.filter(hasFigure);
    const [first] = figures;
    const last = figures.at(-1);
    if (!first || !last) return [];
    return [
      {
        ...{ id, name, shortName, group, unit, about: firstSentence(description) },
        words: aliases.join(' '),
        ...{ first: first.period, last: last.period },
        ...(formula ? { from: [...new Set(seriesBehind(measure))] } : {}),
        terms: [entryFor([shortName, name, ...aliases]), entryFor([unit])].flat(),
      },
    ];
  });
  // The derived ones come last on record, and belong to the group of what they are part of.
  const groups = [...new Set(choices.map(({ group }) => group))];
  return groups.flatMap((group) => choices.filter((choice) => choice.group === group));
});
