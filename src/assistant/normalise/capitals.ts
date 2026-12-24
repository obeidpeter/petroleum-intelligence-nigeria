import type { Token } from '../contract.ts';

export const isInCapitals = (surface: string): boolean => /^\p{Lu}{2,}$/u.test(surface);

/** False for "OIL PRODUCTION IN JUNE", where capitals say nothing about a word. */
export function hasOrdinaryCapitals(tokens: readonly Token[]): boolean {
  const words = tokens.filter(({ surface }) => /^\p{L}{2,}$/u.test(surface));
  return words.filter(({ surface }) => isInCapitals(surface)).length * 2 <= words.length;
}
