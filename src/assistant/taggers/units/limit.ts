// Reads the amount that figures are compared with: "above 1.7 million barrels a day".
import type { OperationValue } from '../../contract.ts';
import type { Sentence } from '../sentence.ts';
import { range } from '../span.ts';
import { isFigure, readAmount } from './read.ts';

export interface Limit {
  limit: NonNullable<OperationValue['limit']>;
  tokens: number[];
  end: number;
}

const timeUnits = 'day|days|week|weeks|month|months|quarter|quarters|year|years';

/** "Average", "1,700 kb/d" and "1.7 million", but not "3,000 customers" and "5 million naira". */
export function readLimit(s: Sentence, from: number): Limit | undefined {
  let at = from;
  while (s.is(at, 'the|a|an|our|its|monthly|about|around|roughly|exactly')) at++;
  if (s.is(at, 'average|mean')) return { limit: 'average', tokens: [at], end: at + 1 };
  const amount = s.isAboutFigures() && s.word(at) ? readAmount(s.question, at) : undefined;
  if (!amount || !isFigure(amount) || !(amount.unit || s.isClosed(amount.end))) return undefined;
  // "Over 6 months" is a time.
  if (s.is(amount.end, timeUnits)) return undefined;
  const { end, ...limit } = amount;
  return { limit, tokens: range(at, end), end };
}
