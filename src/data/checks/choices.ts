// The choices of a business route, with the costs and the steps that belong to an option.
import { isInTotal, partnerOf, sameFee } from '../../shared/costs.ts';
import type { FeeTable, Route } from '../schema.ts';
import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

type Tell = (field: string, message: string) => void;

export function checkChoices({ routes, fees }: Parsed, report: Report) {
  for (const route of routes) {
    const tell: Tell = (field, message) => report(fileOf('routes', route), field, message);
    checkOptions(route, tell);
    checkCosts(route, tell);
    checkSteps(route, tell);
    checkCharges(route, fees, tell);
  }
}

function checkOptions({ choices = [], costs }: Route, tell: Tell) {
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

function checkCosts({ choices = [], costs, permits, startup }: Route, tell: Tell) {
  costs.forEach((cost, index) => {
    const { when, optional, note, step } = cost;
    const field = `costs[${index}]`;
    if (startup && when && isInTotal(cost))
      tell(`${field}.when`, 'a cost that the total counts applies to everyone');
    if (optional && !note) tell(`${field}.note`, 'an optional cost needs a note that says when');
    if (when) checkOption(when, choices, `${field}.when`, tell);
    if (!step) return;
    const permit = permits.find(({ id }) => id === step);
    if (!permit) tell(`${field}.step`, `there is no permit "${step}"`);
    else if (permit.when && !(when && permit.when.some((option) => isSame(option, when))))
      tell(`${field}.step`, `"${step}" does not belong to every option that this cost belongs to`);
  });
}

type Option = NonNullable<Route['costs'][number]['when']>;

function checkOption(
  { choice: name, option }: Option,
  choices: NonNullable<Route['choices']>,
  field: string,
  tell: Tell,
) {
  const choice = choices.find(({ id }) => id === name);
  if (!choice) tell(`${field}.choice`, `there is no choice "${name}"`);
  else if (!choice.options.some(({ id }) => id === option))
    tell(`${field}.option`, `"${choice.id}" has no option "${option}"`);
}

/** A step whose fees belong to some options belongs to the same ones, or the page would differ. */
function checkSteps({ choices = [], costs, permits, unconfirmed = [] }: Route, tell: Tell) {
  unconfirmed.forEach(({ when = [] }, index) =>
    when.forEach((option, at) =>
      checkOption(option, choices, `unconfirmed[${index}].when[${at}]`, tell),
    ),
  );
  permits.forEach(({ when = [], fee, fees = fee ? [fee] : [] }, index) => {
    const field = `permits[${index}].when`;
    when.forEach((option, at) => checkOption(option, choices, `${field}[${at}]`, tell));
    const names = when.map(nameOf);
    checkUnique(names, (at, name) => tell(`${field}[${at}]`, `"${name}" is named twice`));

    const paid = costs.filter((cost) => fees.some((item) => cost.fee && sameFee(cost.fee, item)));
    if (!paid.length || paid.some((cost) => !cost.when)) return;
    const options = paid.flatMap((cost) => (cost.when ? [cost.when] : []));
    // One option of such a choice always applies, so a fee for each of them leaves nobody out.
    const forEveryone = choices.some(
      ({ id, pick, options: all }) =>
        pick === 'one' &&
        all.every((item) =>
          options.some(({ choice, option }) => choice === id && option === item.id),
        ),
    );
    const wanted = forEveryone ? [] : [...new Set(options.map(nameOf))];
    if (wanted.toSorted().join() !== names.toSorted().join())
      tell(
        field,
        `its fees belong to ${wanted.join(', ') || 'every option'}, so the step does too`,
      );
  });
}

const isSame = (a: Option, b: Option) => a.choice === b.choice && a.option === b.option;
const nameOf = ({ choice, option }: Option) => `${choice}/${option}`;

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
