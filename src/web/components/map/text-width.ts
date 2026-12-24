// How wide a text is. The browser measures it; the worker, which has no fonts, estimates it.

/** The width in pixels at this size. Weight 600 is for names that are chosen. */
export type MeasureText = (text: string, size: number, weight?: 400 | 600) => number;

const widths: [signs: RegExp, width: number][] = [
  [/[ijl.,:;'’|!]/, 0.27],
  [/[frtI() \-‑]/, 0.36],
  [/[mwMW]/, 0.88],
  [/[A-Z]/, 0.68],
];

/** A little more than the fonts of the common systems need. */
export const estimateText: MeasureText = (text, size, weight = 400) => {
  let width = 0;
  for (const sign of text) width += widths.find(([signs]) => signs.test(sign))?.[1] ?? 0.57;
  return width * size * (weight === 600 ? 1.06 : 1);
};

/** Measures with the font of the page, and remembers the result. */
export function measureIn(element: Element): MeasureText {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return estimateText;
  const { fontFamily } = getComputedStyle(element);
  const known = new Map<string, number>();
  return (text, size, weight = 400) => {
    const font = `${weight} ${size}px ${fontFamily}`;
    const key = `${font}/${text}`;
    let width = known.get(key);
    if (width === undefined) {
      context.font = font;
      width = context.measureText(text).width;
      known.set(key, width);
    }
    return width;
  };
}
