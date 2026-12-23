// What the names of the publishers' files and the links to them tell.
import { monthNames } from '../../src/shared/periods.ts';

export interface PageLink {
  url: string;
  /** What a reader sees, shortened. */
  text: string;
}

/** Longer addresses and texts are of no use here. */
const longestAddress = 2000;
const longestText = 100;

/** The links of a page, each address once. It takes one pass, however the page is written. */
export function linksIn(html: string, page: URL): PageLink[] {
  const links = new Map<string, PageLink>();
  for (const part of html.split(/<a(?=\s)/i).slice(1)) {
    const end = part.indexOf('>');
    if (end < 0 || end > 2 * longestAddress) continue;
    const [, double, single, bare] =
      /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(part.slice(0, end)) ?? [];
    const address = decodeEntities(double ?? single ?? bare ?? '').trim();
    if (!address || address.length > longestAddress || !URL.canParse(address, page)) continue;
    const url = new URL(address, page);
    url.hash = '';
    if (!/^https?:$/.test(url.protocol) || links.has(url.href)) continue;
    const [inside = ''] = part.slice(end + 1, end + 1 + 10 * longestText).split(/<\/a/i);
    links.set(url.href, { url: url.href, text: toPlainText(inside) });
  }
  return [...links.values()];
}

/** One line without tags and control characters. It is still text from a stranger. */
const toPlainText = (html: string): string =>
  decodeEntities(html.replace(/<[^<>]*>?/g, ' '))
    .replace(/[\p{C}\p{Z}\s]+/gu, ' ')
    .trim()
    .slice(0, longestText);

const entities: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
};
const decodeEntities = (text: string): string =>
  text.replace(/&(?:#(\d{1,6})|([a-z]{2,4}));/gi, (whole, code: string | undefined, name = '') =>
    code ? String.fromCodePoint(Number(code)) : (entities[String(name).toLowerCase()] ?? whole),
  );

// ---------- Names ----------

/** "nuprc-oil_Jan2026.PDF" is nuprc, oil, jan, 2026 and pdf. */
const wordsIn = (text: string): string[] =>
  decodePath(text)
    .toLowerCase()
    // Some publishers add a random code to every name.
    .replace(
      /(?<![a-z0-9])(?:[0-9a-f]{16,}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?![a-z0-9])/g,
      ' ',
    )
    .match(/[a-z]+|\d+/g) ?? [];

function decodePath(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** 1 to 12 for "november", "nov" and "sept". */
function monthOf(word: string): number | undefined {
  if (word === 'sept') return 9;
  const index = monthNames.findIndex((name) =>
    [name.toLowerCase(), name.toLowerCase().slice(0, 3)].includes(word),
  );
  return index < 0 ? undefined : index + 1;
}

/**
 * The folder and the name of a file without its numbers and months. Two files with the same shape
 * are of the same kind, such as the tables of two years.
 */
export function shapeOf(address: string): string {
  const { origin, pathname } = new URL(address);
  const parts = pathname.split('/').map((part) =>
    wordsIn(part)
      .map((word) => (/^\d/.test(word) || monthOf(word) ? '#' : word))
      .filter((word, index, all) => word !== '#' || all[index - 1] !== '#')
      .join(' '),
  );
  return [origin, ...parts].join('/');
}

/** The last month that a name or a text speaks of, or December for a year alone. */
export function periodIn(text: string): string | undefined {
  const words = wordsIn(text);
  const isYear = (word: string | undefined) => /^20\d\d$/.test(word ?? '');
  const toNumber = (word: string | undefined) =>
    /^(0?[1-9]|1[0-2])$/.test(word ?? '') ? Number(word) : undefined;
  const periods: string[] = [];
  let start = 0;
  words.forEach((word, index) => {
    const [, joinedYear, joinedMonth] = /^(20\d\d)(0[1-9]|1[0-2])(?:[0-3]\d)?$/.exec(word) ?? [];
    if (joinedYear) return void periods.push(`${joinedYear}-${joinedMonth}`);
    if (!isYear(word)) return;
    const following = words.findIndex((other, place) => place > index && isYear(other));
    const end = following < 0 ? words.length : following;
    const monthIn = (from: number, to: number) =>
      words
        .slice(from, to)
        .flatMap((other) => monthOf(other) ?? [])
        .at(-1);
    const before = monthIn(start, index);
    const after = monthIn(index + 1, end);
    const month = before ?? after ?? toNumber(words[index + 1]) ?? toNumber(words[index - 1]) ?? 12;
    // The months up to here belong to this year.
    start = before === undefined && after !== undefined ? end : index + 1;
    periods.push(`${word}-${String(month).padStart(2, '0')}`);
  });
  return periods.sort().at(-1);
}
