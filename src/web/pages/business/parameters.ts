import type { Picked } from '../../../shared/costs.ts';
import { oncePer } from '../../../shared/once.ts';
import { manyOf, oneOf, type Parameter } from '../../lib/query.ts';
import type { Route } from './plan.ts';

export type Choice = NonNullable<Route['choices']>[number];

/** What the address says when the reader wants none of the options. No option has this id. */
export const none = 'none';

/** The label of each option, by its id. */
const labelsOf = ({ options }: Choice) =>
  Object.fromEntries(options.map(({ id, label }) => [id, label]));

const what = ({ label }: Choice) => `answer to “${label}”`;

function one(choice: Choice): Parameter<readonly string[]> {
  const [start = ''] = choice.start;
  const { read } = oneOf({ what: what(choice), options: labelsOf(choice), usual: start });
  return {
    usual: [start],
    read(asked) {
      const { value, ...rest } = read(asked);
      return { value: [value], ...rest };
    },
    write: (value) => value,
  };
}

function any(choice: Choice): Parameter<readonly string[]> {
  const { read } = manyOf({
    what: what(choice),
    plural: `answers to “${choice.label}”`,
    options: labelsOf(choice),
    usual: choice.start,
  });
  return {
    usual: choice.start,
    read(asked) {
      const words = asked.flatMap((text) => text.split(',')).map((word) => word.trim());
      // A form says "none" beside the boxes that are ticked, because it cannot say it otherwise.
      const others = words.filter((word) => word !== none);
      if (words.length && !others.length) return { value: [] };
      const { value, ...rest } = read(others);
      // In the order of the page, so that one set of answers reads the same in every link.
      return { value: Object.keys(labelsOf(choice)).filter((id) => value.includes(id)), ...rest };
    },
    write: (value) => (value.length ? value : none),
  };
}

/** One parameter for each choice of a route, with the id of the choice as its name. */
export const parametersOf = oncePer(
  ({ choices = [] }: Route): Record<string, Parameter<readonly string[]>> =>
    Object.fromEntries(
      choices.map((choice) => [choice.id, choice.pick === 'one' ? one(choice) : any(choice)]),
    ),
);

/** The labels of what is picked: "Storage of the plant: 5.1 to 10 tonnes". */
export const inWords = ({ choices = [] }: Pick<Route, 'choices'>, picked: Picked): string[] =>
  choices.map((choice) => {
    const labels = choice.options.filter(({ id }) => picked[choice.id]?.includes(id));
    return `${choice.label}: ${labels.map(({ label }) => label).join(', ') || 'none'}`;
  });
