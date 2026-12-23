import { line, response, type LegacyIntent } from './question.ts';

/** The id of the one series the question is about, if it is clear. */
export function measureIn(q: string): string | undefined {
  const oil = /\boil\b|\bcrude\b|condensate|barrels|b\/d/.test(q);
  const gas = /\bgas\b|mmscf|bscf/.test(q);
  if (oil === gas) return;
  if (oil) {
    const crude =
      /crude(?: only|-only)|excluding condensate|^crude|\bcrude\b/.test(q) &&
      !/crude and condensate|including condensate|crude plus condensate/.test(q);
    return crude ? 'crude' : 'combined';
  }
  if (/domestic|sales|sold locally/.test(q)) return 'domestic';
  return /gross|produc|output|extract/.test(q) ? 'gas' : undefined;
}

export const unclearMeasure: LegacyIntent = ({ q }) => {
  if (measureIn(q)) return;
  return response('Which measure should I use?', [
    line(
      'Clarification',
      'Choose combined oil and condensate, crude oil only, gross gas production, or domestic gas sales. Add a month or two months for a comparison.',
    ),
  ]);
};
