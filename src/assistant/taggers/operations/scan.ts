// Finds the words of a calculation in one sentence, each for itself.
import { readUnit } from '../../../shared/conversion.ts';
import type { OperationValue } from '../../contract.ts';
import type { Sentence } from '../sentence.ts';
import { range } from '../span.ts';
import { readAmount } from '../units/read.ts';
import tests from './senses.ts';
import { cores, type Core, type Kind } from './words.ts';

export interface Item {
  kind: Kind;
  value: Partial<OperationValue>;
  tokens: number[];
  /** The first word of the phrase that was found, and the index after its last. */
  start: number;
  end: number;
}

export function scan(s: Sentence): Item[] {
  const items: Item[] = [];
  for (let at = s.start; at < s.end;) {
    const phrase = cores.find(
      s.question,
      at,
      ({ end, meaning: { kind, when } }) =>
        end <= s.end &&
        (!when || tests[when](s, at, end)) &&
        (kind !== 'limit' || readLimit(s, end) !== undefined),
    );
    const item = phrase ? itemOf(s, at, phrase.end, phrase.meaning) : readDoing(s, at);
    if (item) items.push(item);
    at = phrase && item ? item.end : at + 1;
  }
  return items;
}

function itemOf(s: Sentence, start: number, end: number, { kind, value, when }: Core): Item {
  // In "as a percentage" the article says nothing. In "a month" it does.
  const tokens = range(start, end).filter(
    (at) => at === start || kind === 'list' || !s.is(at, 'a|an|the'),
  );
  const item = { kind, value, tokens, start, end };
  if (kind === 'limit') {
    const { limit, ...own } = readLimit(s, end) as Limit;
    return { ...item, value: { ...value, limit }, tokens: tokens.concat(own.tokens), end: own.end };
  }
  if (when !== 'level') return item;
  if (s.is(start - 1, 'how')) {
    const verb = s.find('go|get|got|reach', end);
    return { ...item, tokens: [start - 1, start, ...(verb ? [verb] : [])] };
  }
  // "Production was low in June" is a judgement, which no figure gives.
  return s.is(start - 1, 'the|its|a|new|and|or') ? item : { ...item, kind: 'unsupported' };
}

interface Limit {
  limit: NonNullable<OperationValue['limit']>;
  tokens: number[];
  end: number;
}

/** "Average", "1,700 kb/d" and "1.7 million", but not "3,000 customers" and "5 million naira". */
function readLimit(s: Sentence, from: number): Limit | undefined {
  let at = from;
  while (s.is(at, 'the|a|an|our|its|monthly|about|around|roughly|exactly')) at++;
  if (s.is(at, 'average|mean')) return { limit: 'average', tokens: [at], end: at + 1 };
  const amount = s.isAboutFigures() && s.word(at) ? readAmount(s.question, at) : undefined;
  if (!amount) return undefined;
  const { value, unit, end } = amount;
  const isYear = Number.isInteger(value) && value >= 1900 && value < 2100;
  return (unit ? readUnit(unit)?.dimension === 'volume' : !isYear && s.isClosed(end))
    ? { limit: { value, ...(unit ? { unit } : {}) }, tokens: range(at, end), end }
    : undefined;
}

/** "How is oil production doing", "how has it moved". */
function readDoing(s: Sentence, at: number): Item | undefined {
  if (!s.is(at, 'how') || !s.is(at + 1, 'is|are|was|has|have|did')) return undefined;
  const verb = s.find('doing|performing|performed|moved|moving|fared|faring', at);
  return verb && s.isClosed(verb + 1) && s.isAboutFigures()
    ? { kind: 'trend', value: {}, tokens: [at, verb], start: verb, end: verb + 1 }
    : undefined;
}
