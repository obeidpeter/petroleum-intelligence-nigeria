import { hasFigure, shownMeasures } from '../../../shared/shown.ts';
import { nameInText } from '../../../shared/words.ts';
import type { Choice } from './reading.ts';

/** Every measure that has a figure, group by group. */
export const choicesOf = (data: Parameters<typeof shownMeasures>[0]): Choice[] =>
  [...shownMeasures(data).values()].flatMap((measure) => {
    const { id, name, group, months, quantity } = measure;
    const figures = months.filter(hasFigure);
    const [first] = figures;
    const last = figures.at(-1);
    if (!first || !last) return [];
    // Barrels a day and the volume of a month add up to barrels and to a volume.
    const hasTotal = quantity === 'rate' || quantity === 'volume';
    const span = { from: first.period, to: last.period };
    return [
      { id, name, aliases: measure.aliases, inText: nameInText(measure), group, ...span, hasTotal },
    ];
  });
