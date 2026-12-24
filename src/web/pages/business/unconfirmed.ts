// A payment that the law asks for and no fee table holds. A sum that leaves it out has to say so,
// because it can be many times the sum.
import type { Amount } from '../../../shared/costs.ts';
import { citedSource } from '../../lib/cites.ts';
import type { Site } from '../../lib/site.ts';
import type { Plan, Route } from './plan.ts';
import type { CostLine } from './route.tsx';

/** The event of the calendar that a route names when its licence pays into the fund. */
const event = 'nmdpra-remediation-fund-contribution';
const term = 'environmental-remediation-fund';
const regulations = 'nmdpra-remediation-fund-regulations-2023';
const daysInYear = 365;

export interface Unconfirmed extends CostLine {
  /** The page that explains it. */
  to: string;
}

/** The payment into the remediation fund, for a business whose licence the Act ties to it. */
export function unconfirmedOf(
  site: Site,
  { dates = [] }: Route,
  { main }: Plan,
): Unconfirmed | undefined {
  // The permit of a workshop or of a service company is no licence under the Act.
  if (!dates.includes(event) || !main.some(({ title }) => /\blicen[cs]es?\b/i.test(title))) return;
  const { definition, cites } = site.get('glossary', term);
  const cite = cites.find(({ source }) => source === regulations);
  const amount = yearlyRate(definition);
  return {
    id: 'remediation-fund',
    to: `glossary/${term}`,
    label: 'Environmental remediation fund, for a year',
    note: 'The Act makes this payment a condition for the grant of a licence, and the regulations name no exception for small sites. This site has not confirmed whether NMDPRA charges it to a business like this. Ask NMDPRA in writing before you plan with the sum.',
    ...(amount ? { amount } : {}),
    ...(cite ? { price: citedSource(site, cite) } : {}),
  };
}

/** Reads "US$32 to US$40 a day for each licence", and counts a whole year. */
export function yearlyRate(text: string): Amount | undefined {
  const [, low, high] = /US\$([\d.]+) to US\$([\d.]+) a day for each licence/.exec(text) ?? [];
  return low && high
    ? { currency: 'USD', low: Number(low) * daysInYear, high: Number(high) * daysInYear }
    : undefined;
}
