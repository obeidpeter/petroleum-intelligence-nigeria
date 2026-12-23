// The choices of a business route, and the costs that count only when an option is picked.
import { findFee, sameFee, type FeeName } from '../../shared/costs.ts';
import type { FeeTable, Route } from '../schema.ts';
import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

type Tell = (field: string, message: string) => void;

export function checkChoices({ routes, fees }: Parsed, report: Report) {
  for (const route of routes) {
    const tell: Tell = (field, message) => report(fileOf('routes', route), field, message);
    checkOptions(route, tell);
    checkCosts(route, tell);
    checkCharges(route, fees, tell);
  }
}

function checkOptions({ choices = [], costs, startup }: Route, tell: Tell) {
  if (startup && choices.length) tell('choices', 'a route with a total has no choices');
  checkUnique(
    choices.map(({ id }) => id),
    (index, id) => tell(`choices[${index}].id`, `"${id}" is used twice`),
  );
  choices.forEach(({ id, pick, options, start }, index) => {
    const field = `choices[${index}]`;
    checkUnique(
      options.map((option) => option.id),
      (at, option) => tell(`${field}.options[${at}].id`, `"${option}" is used twice`),
    );
    options.forEach((option, at) => {
      if (!costs.some(({ when }) => when?.choice === id && when.option === option.id))
        tell(`${field}.options[${at}]`, `no cost belongs to "${option.id}"`);
    });
    checkUnique(start, (at, option) => tell(`${field}.start[${at}]`, `"${option}" is used twice`));
    start.forEach((option, at) => {
      if (!options.some((item) => item.id === option))
        tell(`${field}.start[${at}]`, `there is no option "${option}"`);
    });
    if (pick === 'one' && start.length !== 1)
      tell(`${field}.start`, `one option applies, so it needs one option, not ${start.length}`);
  });
}

function checkCosts({ choices = [], costs, startup }: Route, tell: Tell) {
  costs.forEach(({ when, optional, note }, index) => {
    const field = `costs[${index}]`;
    if (optional && startup) tell(`${field}.optional`, 'a route with a total counts every cost');
    if (optional && !note) tell(`${field}.note`, 'an optional cost needs a note that says when');
    if (!when) return;
    const choice = choices.find(({ id }) => id === when.choice);
    if (!choice) tell(`${field}.when.choice`, `there is no choice "${when.choice}"`);
    else if (!choice.options.some(({ id }) => id === when.option))
      tell(`${field}.when.option`, `"${choice.id}" has no option "${when.option}"`);
  });
}

/** The rows of a fee table that are paid together: how the id of the fee and of its charge end. */
const endings = [
  ['', '-processing'],
  ['-fee', '-service-charge'],
] as const;

/** The charge that goes with a fee, or the fee that goes with a charge. */
function partnerOf({ table, row }: FeeName, fees: FeeTable[]): FeeName | undefined {
  return endings
    .flatMap(([fee, charge]) => {
      if (row.endsWith(charge)) return row.slice(0, -charge.length) + fee;
      return row.endsWith(fee) ? row.slice(0, row.length - fee.length) + charge : [];
    })
    .map((name) => ({ table, row: name }))
    .find((name) => findFee(fees, name));
}

function checkCharges({ costs }: Route, fees: FeeTable[], tell: Tell) {
  const conditions = ({ when, optional }: Route['costs'][number]) =>
    JSON.stringify([when?.choice, when?.option, optional]);
  costs.forEach((cost, index) => {
    const partner = cost.fee && partnerOf(cost.fee, fees);
    if (!partner) return;
    if (
      !costs.some(
        (other) =>
          other.fee && sameFee(other.fee, partner) && conditions(other) === conditions(cost),
      )
    )
      tell(
        `costs[${index}].fee`,
        `"${partner.row}" is paid with this fee, so a cost with it needs the same conditions`,
      );
  });
}
