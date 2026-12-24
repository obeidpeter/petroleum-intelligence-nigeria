// The questions that the page offers before a reader has one. They are written from the records, so
// that they follow the data. A test asks each of them and expects an answer.
import { nextDates } from '../../../shared/calendar.ts';
import { hasFigure, shownMeasures } from '../../../shared/shown.ts';
import { addMonths } from '../../../shared/periods.ts';
import { labelInText, questionFor } from '../../../shared/words.ts';
import { kindInText, stateInText } from '../../lib/places.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { questionOf, type Choice } from './reading.ts';

export interface Example {
  question: string;
  /** What kind of question it is, in a word or two. */
  kind: string;
}

/** The records that make the best examples. Without one of them, the first of its kind serves. */
const best = {
  figure: 'combined',
  comparison: 'gas-flared',
  layer: 'refinery',
  route: 'lpg-distribution',
  term: 'condensate',
  date: 'monthly-royalty-return',
};

export function examplesOf(site: Site, today: string, choices: readonly Choice[]): Example[] {
  const pick = <Item extends { id: string }>(id: string, items: readonly Item[]) =>
    items.find((item) => item.id === id) ?? items[0];
  const figure = pick(best.figure, choices);
  const compared = pick(
    best.comparison,
    choices.filter((choice) => hasYearBefore(site, choice)),
  );
  const place = placeOf(site);
  const route = pick(best.route, site.routes);
  const term = pick(best.term, site.glossary);
  // It comes round every month or year, so there is always a next time.
  const date = pick(
    best.date,
    site.calendar.filter((event) => (event.monthly ?? event.yearly) && nextDates(event, today)[0]),
  );
  return [
    figure && { kind: 'Figure', question: questionFor({ shortName: figure.inText }, figure.to) },
    compared && {
      kind: 'Comparison',
      question: questionOf({ measure: compared.id, month: compared.to, against: 'year' }, choices),
    },
    place && {
      kind: 'Place',
      question: `Which ${kindInText(place.layer)} are in ${stateInText(place.state)}?`,
    },
    route && {
      kind: 'Permit and fee',
      question: `Which permits do I need for ${labelInText(route.name)}?`,
    },
    term && { kind: 'Term', question: `What does “${labelInText(term.term)}” mean?` },
    date && { kind: 'Date', question: `When is the ${labelInText(date.title)} due?` },
  ].filter((example) => example !== undefined);
}

const hasYearBefore = (site: Site, { id, to }: Choice): boolean =>
  shownMeasures(site)
    .get(id)
    ?.months.some((month) => hasFigure(month) && month.period === addMonths(to, -12)) ?? false;

/** The state with the most facilities of one kind. */
function placeOf(site: Site): { layer: RecordOf<'layers'>; state: RecordOf<'states'> } | undefined {
  const layer = site.find('layers', best.layer) ?? site.layers[0];
  if (!layer) return undefined;
  const count = (state: RecordOf<'states'>) =>
    site.inState(state.id).filter((asset) => asset.layer === layer.id).length;
  const [state] = [...site.states].sort((a, b) => count(b) - count(a));
  return state && { layer, state };
}
