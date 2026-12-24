// Every way to answer the choices of a business route.
import type { Picked } from '../../../../src/shared/costs.ts';
import type { Route } from '../../../../src/web/pages/business/plan.ts';

export function everyPick({ choices = [] }: Pick<Route, 'choices'>): Picked[] {
  return choices.reduce<Picked[]>(
    (picks, { id, pick, options }) => {
      const answers = pick === 'one' ? options.map((option) => [option.id]) : setsOf(options);
      return picks.flatMap((picked) => answers.map((answer) => ({ ...picked, [id]: answer })));
    },
    [{}],
  );
}

/** Every set of options, also the empty one. */
const setsOf = (options: readonly { id: string }[]): string[][] =>
  options.reduce<string[][]>((sets, { id }) => [...sets, ...sets.map((set) => [...set, id])], [[]]);
