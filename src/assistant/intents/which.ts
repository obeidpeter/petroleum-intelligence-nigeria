// The question back when it is not clear which figure is meant. The same for every intent.
import { byId } from '../../shared/by-id.ts';
import type { Measure } from '../../shared/measures.ts';
import type { Draft, Option, ParsedQuery, Span } from '../contract.ts';
import { listOf, nameInText } from '../respond/words.ts';
import { noQuery } from '../respond/blocks.ts';

/** A question back names no figure and no month. */
export const askQuery: ParsedQuery = { ...noQuery, intent: 'series' };

const mostOptions = 5;

/** The measures that the words could mean, or the headline figures when there are no words for one. */
export function offeredFor(
  measure: Span<'measure'> | undefined,
  all: readonly Measure[],
): Measure[] {
  const headlines = all.filter((item) => item.display?.kpi);
  const offered = measure
    ? measure.value.ids.flatMap((id) => byId(all, id) ?? [])
    : headlines.length > 1
      ? headlines
      : [...all];
  return offered.slice(0, mostOptions);
}

/** "Production in November": oil or gas? `questionFor` puts the whole question about one of them. */
export function askWhichOf(
  measure: Span<'measure'> | undefined,
  offered: readonly Measure[],
  questionFor: (measure: Measure) => string | undefined,
  asked = 'The question does not say which figure it is about.',
): Draft {
  return {
    kind: 'clarify',
    title: 'Which figure do you mean?',
    reading: measure
      ? `"${measure.surface}" could be ${listOf(offered.map(nameInText), 'or')}.`
      : asked,
    query: askQuery,
    options: offered.flatMap((item): Option[] => {
      const question = questionFor(item);
      return question ? [{ label: item.name, question }] : [];
    }),
  };
}
