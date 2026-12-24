import { costRange, findFee, isInTotal, sameFee } from '../../shared/costs.ts';
import { formatNumber } from '../../shared/format.ts';
import type { FeeTable, Route } from '../schema.ts';
import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

type Cost = Route['costs'][number];

/** The page of a business route has a place for each of these. Other steps are allowed. */
const neededSteps = [
  'customers',
  'validation',
  'launch',
  'first-customer',
  'equipment',
  'permits',
  'safety',
  'intelligence',
];

export function checkRoutes({ routes, fees }: Parsed, report: Report) {
  checkLaterYears(fees, report);
  for (const route of routes) {
    const file = fileOf('routes', route);
    const tell = (field: string, message: string) => report(file, field, message);
    route.costs.forEach((cost, index) =>
      checkCost(cost, fees, (field, message) =>
        tell(`costs[${index}]${field && `.${field}`}`, message),
      ),
    );
    checkTotals(route, fees, tell);

    for (const id of neededSteps)
      if (!route.steps.some((step) => step.id === id))
        tell('steps', `the route page needs a step with the id "${id}"`);
    for (const field of ['costs', 'steps', 'permits'] as const)
      checkUnique(
        route[field].map((item) => item.id),
        (index, id) => tell(`${field}[${index}].id`, `"${id}" is used twice`),
      );
    route.permits.forEach(({ fee, fees = fee ? [fee] : [], ...permit }, index) => {
      if (fee && fees[0] !== fee)
        tell(`permits[${index}].fees`, 'takes the place of "fee"; remove one of them');
      for (const own of fees)
        if (!route.costs.some((cost) => cost.fee && sameFee(cost.fee, own)))
          tell(`permits[${index}]`, `no cost has the fee "${own.row}" of "${permit.id}"`);
    });
    for (const id of route.dates ?? [])
      if (route.permits.some(({ dates = [] }) => dates.includes(id)))
        tell('dates', `"${id}" comes with a permit already; name it in one place`);
    if (route.permits.length && !route.permits.some(({ main }) => main))
      tell('permits', 'none is marked as "main", so the page cannot name the licence');
    checkUnique(
      route.permits.map((permit) => permit.order),
      (index, order) => tell(`permits[${index}].order`, `the place ${order} is taken twice`),
    );
  }
}

/** What a row says about later years agrees with the row that it names for them. */
function checkLaterYears(fees: FeeTable[], report: Report) {
  for (const table of fees)
    table.rows.forEach(({ per, everyYear, again }, index) => {
      const tell: Tell = (field, message) =>
        report(fileOf('fees', table), `rows[${index}].${field}`, message);
      if (everyYear && again) tell('again', 'is for a fee that is not paid every year');
      if (!everyYear || everyYear === 'same-fee') return;
      const later = findFee(fees, everyYear);
      // An unknown row has been reported already.
      if (!later) return;
      if (later.everyYear !== 'same-fee')
        tell('everyYear', `"${later.id}" does not say that it is paid every year itself`);
      if (later.per && later.per !== per)
        tell('everyYear', `"${later.id}" is charged per ${later.per}, and this row is not`);
    });
}

type Tell = (field: string, message: string) => void;

/** What each basis asks for. The source of a statutory cost is the source of its fee table. */
function checkCost({ basis, low, high, fee, source, note }: Cost, fees: FeeTable[], tell: Tell) {
  const hasAmounts = low !== undefined || high !== undefined;
  if (basis === 'statutory') {
    if (!fee) tell('fee', 'a statutory cost needs the row of a fee table');
    const per = fee && findFee(fees, fee)?.per;
    if (per && fee.quantity === undefined)
      tell('fee.quantity', `the fee is charged per ${per}; say how many times it is paid`);
    if (hasAmounts)
      tell('', 'a statutory cost takes its amount from the fee table; remove low and high');
    return;
  }
  if (fee) tell('fee', `only a statutory cost has a fee, not one with the basis "${basis}"`);
  if (basis === 'quote') {
    if (hasAmounts) tell('', 'the amount of a quote is not known; remove low and high');
    if (!note) tell('note', 'a quote needs a note that says whom to ask');
    return;
  }
  if (low === undefined || high === undefined)
    tell('', `the basis "${basis}" needs a low and a high amount`);
  else if (low > high) tell('', 'the low amount is above the high amount');
  if (basis === 'published-price' && !source) tell('source', 'a published price needs a source');
}

function checkTotals(route: Route, fees: FeeTable[], tell: Tell) {
  const { startup, workingCapital, workingCapitalBasis } = route;
  if ((startup === undefined) !== (workingCapital === undefined))
    tell('startup', 'a route has both startup and workingCapital, or neither');
  if ((workingCapital === undefined) !== (workingCapitalBasis === undefined))
    tell('workingCapitalBasis', 'goes with workingCapital, and only with it');
  if (!startup) return;

  const ranges = route.costs.filter(isInTotal).map((cost) => {
    const range = costRange(cost, fees);
    if (!range) tell('startup', `"${cost.id}" has no amount, so the route can have no total`);
    return range;
  });
  if (ranges.includes(undefined)) return;
  for (const end of ['low', 'high'] as const) {
    const sum = ranges.reduce((total, range) => total + (range?.[end] ?? 0), 0);
    if (sum !== startup[end])
      tell(
        `startup.${end}`,
        `is ${formatNumber(startup[end], 0)}, but the costs add up to ${formatNumber(sum, 0)}`,
      );
  }
}
