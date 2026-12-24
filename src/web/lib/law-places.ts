// Reads the places in a document that a record names, such as "Sections 72(1) and 77(2)", so that
// two records about the same section find each other.

/** What the numbers count, and the numbers: "Schedule A, items" and "3.2 to 4". */
const place = /^\s*(\D+?)\s+(\d[\d.]*(?:(?:,|\s|and|to)+\d[\d.]*)*)/;
/** One number, or the first and the last of a range. */
const numbers = /(\d+(?:\.\d+)?)(?:\s+to\s+(\d+(?:\.\d+)?))?/g;

/**
 * Every place that a locator names, one by one: "section 72" and "section 77". Smaller parts are
 * left out, because one record may name section 72(1) and another the whole of it.
 */
export function placesIn(locator: string): string[] {
  const places = locator.split(';').flatMap((part) => {
    // Without "(2) and (3)", and without the words that a place quotes from the document.
    const plain = part.replace(/\([^)]*\)/g, '').replace(/["“].*/, '');
    const [, kind = '', list = ''] = place.exec(plain) ?? [];
    const name = kind.toLowerCase().replace(/s$/, '');
    return [...list.matchAll(numbers)].flatMap(([, first = '', last]) =>
      (last === undefined ? [first] : rangeOf(first, last)).map((number) => `${name} ${number}`),
    );
  });
  return [...new Set(places)];
}

/** "11 to 13" is 11, 12 and 13. "3.2 to 4" goes through the parts of 3, of which there are few. */
function rangeOf(first: string, last: string): string[] {
  const [[major = 0, minor], [lastMajor = 0, lastMinor]] = [first, last].map((number) =>
    number.split('.').map(Number),
  ) as [number[], number[]];
  const count = (from: number, to: number) =>
    Array.from({ length: Math.max(to - from + 1, 0) }, (_, index) => from + index);
  if (minor === undefined) return count(major, lastMajor).map(String);
  const isSamePart = major === lastMajor;
  return [
    ...count(minor, isSamePart ? (lastMinor ?? minor) : 9).map((part) => `${major}.${part}`),
    ...(isSamePart ? [] : [...count(major + 1, lastMajor).map(String), last]),
  ];
}
