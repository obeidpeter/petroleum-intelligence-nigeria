import { inputsOf } from '../../shared/measures.ts';
import type { Context } from '../contract.ts';

/** The stored series that a measure is made of. For a stored one, that is the measure itself. */
export function storedInputs(id: string, measures: Context['measures']): string[] {
  const formula = measures.get(id)?.measure.formula;
  return formula
    ? [...new Set(inputsOf(formula).flatMap((input) => storedInputs(input, measures)))]
    : [id];
}
