/**
 * True when two figures are no further apart than allowed. A difference of 0.01 between decimals
 * can come out as 0.010000000009, so a billionth of the figures is always allowed.
 */
export const isWithin = (a: number, b: number, allowed: number): boolean =>
  Math.abs(a - b) <= allowed + 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
