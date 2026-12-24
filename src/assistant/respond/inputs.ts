import { inputsOf } from '../../shared/measures.ts';
import type { Context } from '../contract.ts';
import { unique } from '../../shared/unique.ts';

/** The stored series that a measure is made of. For a stored one, that is the measure itself. */
export function storedInputs(id: string, measures: Context['measures']): string[] {
  const formula = measures.get(id)?.measure.formula;
  return formula
    ? unique(inputsOf(formula).flatMap((input) => storedInputs(input, measures)))
    : [id];
}
