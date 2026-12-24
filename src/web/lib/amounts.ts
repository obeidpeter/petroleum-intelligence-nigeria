// Amounts that a reader types.

/** The largest amount that a field takes. */
export const mostAmount = 1e12;

/** Reads "1716.74" or "1,716.74". Undefined for anything that is no number from 0 upwards. */
export function readAmount(text: string): number | undefined {
  const written = text.trim();
  // "1716,74" could be meant in two ways, so it is refused.
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(written)) return undefined;
  const amount = Number(written.replaceAll(',', ''));
  return amount <= mostAmount ? amount : undefined;
}
