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

/** "Average", "1,700 kb/d" and "1.7 million", but not "3,000 customers" and "5 million naira". */
export function readLimit(s: Sentence, from: number): Limit | undefined {
  let at = from;
  while (s.is(at, 'the|a|an|our|its|monthly|about|around|roughly|exactly')) at++;
  if (s.is(at, 'average|mean')) return { limit: 'average', tokens: [at], end: at + 1 };
  const amount = s.word(at) ? readAmount(s.question, at) : undefined;
  // "Months with more than 1,700 kb/d" names no figure, and is about one.
  const isRate = /barrel|cf/.test(amount?.unit ?? '') && s.has('month|months|quarter|quarters');
  if (!amount || !(isRate || s.isAboutFigures() || s.has('rig|rigs'))) return undefined;
  const { end, ...limit } = amount;
  // "Over 6 months" is a time, and only stocks are measured in days.
  if (s.is(end, 'day|days') && s.has('stock|stocks'))
    return { limit: { ...limit, unit: 'days' }, tokens: range(at, end + 1), end: end + 1 };
  if (s.is(end, 'day|days|week|weeks|month|months|quarter|quarters|year|years')) return undefined;
  // "The flaring rate was above 8%". Elsewhere, a percentage may be that of a change.
  if (s.is(end, '%|percent') && s.has('rate|share|proportion'))
    return { limit: { ...limit, unit: '%' }, tokens: range(at, end + 1), end: end + 1 };
  // "More than 40 active rigs": the rigs are what is counted.
  const isCount = s.is(end, 'rig|rigs') || (s.is(end, 'active') && s.is(end + 1, 'rig|rigs'));
  // "Above $80" is a price, which only a barrel has here.
  const isPrice = /^US\$/.test(limit.unit ?? '') && s.has('price|prices|bonny|barrel|oil|crude');
  if (!isCount && !isPrice && !(isFigure(amount) && (limit.unit || s.isClosed(end))))
    return undefined;
  return { limit, tokens: range(at, end), end };
}
