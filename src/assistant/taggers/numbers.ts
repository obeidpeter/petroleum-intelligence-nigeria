// Small numbers written as words, and places in an order.
import type { Token } from '../contract.ts';

const cardinals = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const ordinals = 'first second third fourth fifth sixth seventh eighth ninth tenth'.split(' ');

export const numberWords: ReadonlySet<string> = new Set(cardinals);
export const ordinalWords: readonly string[] = ordinals;

/** 3 for "3" and "three". */
export function numberIn(token: Pick<Token, 'text' | 'number'> | undefined): number | undefined {
  if (token?.number !== undefined) return token.number;
  const value = cardinals.indexOf(token?.text ?? '');
  return value < 0 ? undefined : value;
}

/** 2 for "second" and "2nd". */
export function placeIn(token: Pick<Token, 'text'> | undefined): number | undefined {
  const [, digits] = /^(\d{1,2})(?:st|nd|rd|th)$/.exec(token?.text ?? '') ?? [];
  if (digits) return Number(digits);
  const place = ordinals.indexOf(token?.text ?? '') + 1;
  return place || undefined;
}
