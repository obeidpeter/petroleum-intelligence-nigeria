// Reads one unit, or an amount with its unit, from a certain word on.
import { readUnit, shortGasUnits } from '../../../shared/conversion.ts';
import type { Question, Token } from '../../contract.ts';
import { numberIn } from '../numbers.ts';

/** What one or more words say about a unit. */
interface Part {
  base: string;
  scale?: string;
  perDay?: boolean;
}

/** Words for a unit, with the name that src/shared/conversion.ts has for it. */
const unitNames: Record<string, string> = {
  'barrel|barrels|bbl|bbls|stb': 'barrels',
  'litre|litres|ltr|ltrs': 'litres',
  'gallon|gallons': 'gallons',
  'cubic metre|cubic metres|cubic meter|cubic meters|cubic m|m3|cbm': 'cubic metres',
  'cubic foot|cubic feet|cubic ft|standard cubic foot|standard cubic feet|cf|scf': 'cubic feet',
  'tonne|tonnes|metric tonne|metric tonnes|mt': 'tonnes',
  'kg|kgs|kilogram|kilograms|kilo|kilos': 'kilograms',
  'barrel of oil equivalent|barrels of oil equivalent|oil equivalent|boe':
    'barrels of oil equivalent',
  'joule|joules': 'joules',
  'btu|british thermal unit|british thermal units': 'BTU',
  'kwh|kilowatt hour|kilowatt hours': 'kilowatt hours',
  'mwh|megawatt hour|megawatt hours': 'megawatt hours',
  'gwh|gigawatt hour|gigawatt hours': 'gigawatt hours',
  'kw|kilowatt|kilowatts': 'kilowatts',
  'mw|megawatt|megawatts': 'megawatts',
  'dollar|dollars|us dollar|us dollars|usd': 'US$',
  'naira|ngn': 'naira',
  'euro|euros|eur': 'euros',
  'pound|pounds|gbp': 'pounds',
};
const byWords = new Map(
  Object.entries(unitNames).flatMap(([words, base]) =>
    words.split('|').map((word) => [word, base]),
  ),
);
const longest = 4;

const scaleWords = new Map([
  ...['thousand', 'million', 'billion', 'trillion'].flatMap((scale): [string, string][] => [
    [scale, scale],
    [`${scale}s`, scale],
  ]),
  ['k', 'thousand'],
  ['m', 'million'],
  ['mn', 'million'],
  ['mm', 'million'],
  ['bn', 'billion'],
]);
/** What a letter before a short form stands for. "M" is a million in Nigeria, but Mscf is a thousand. */
const oilScales: Record<string, string> = { k: 'thousand', m: 'million', mm: 'million' };
const gasScales: Record<string, string> = {
  m: 'thousand',
  mm: 'million',
  b: 'billion',
  t: 'trillion',
};

/** "Bopd", "kb/d", "mmbbl", "bscfd": a scale, a unit and perhaps a day in one word. */
function readShort(word: string, isBeforeDay: boolean): Part | undefined {
  const [, scale = '', unit = '', day] =
    /^(k|mm|m|b|t)??(bbls?|boe|btu|bo|b|scf|cf|cm)(p?d)?$/.exec(word) ?? [];
  const perDay = day !== undefined;
  // "B" and "mb" alone are no units. "B/d" and "mbd" are.
  if (!unit || (/^bo?$/.test(unit) && !perDay && !isBeforeDay)) return undefined;
  const isGas = /^s?cf|cm$/.test(unit);
  if (unit === 'cm' && !/^(mm|b|t)$/.test(scale)) return undefined;
  const base =
    unit === 'btu'
      ? 'BTU'
      : unit === 'cm'
        ? 'cubic metres'
        : unit === 'boe'
          ? 'barrels of oil equivalent'
          : isGas
            ? 'cubic feet'
            : 'barrels';
  // Mbbl, Mboe and Mbtu come from the American trade, where M is a thousand.
  const isThousand = isGas || /^(bbls?|boe|btu)$/.test(unit);
  const own = (isThousand ? gasScales : oilScales)[scale];
  return scale && !own ? undefined : { base, perDay, ...(own ? { scale: own } : {}) };
}

export interface UnitRead {
  unit: string;
  /** The index after the last word. */
  end: number;
  /** Has "a day" in it. */
  perDay: boolean;
  /** One that may be asked for per day: an amount of oil or gas, and not money. */
  isAmount: boolean;
}

const textAt = (question: Question, at: number) => question.tokens[at]?.text ?? '';
const gapAt = ({ tokens }: Question, at: number) => (tokens[at] as Token | undefined)?.gap ?? '';
/** No comma or other sign stands before the word. A hyphen and a slash are allowed. */
const goesOn = (question: Question, at: number) =>
  at < question.tokens.length && !/[^-/]/.test(gapAt(question, at));

/** "Per day", "a day", "/d", "daily": the index after it, or undefined. */
export function readDay(question: Question, at: number): number | undefined {
  if (!goesOn(question, at)) return undefined;
  const [word, next] = [textAt(question, at), textAt(question, at + 1)];
  if (word === 'daily') return at + 1;
  if (gapAt(question, at) === '/' && /^(d|day)$/.test(word)) return at + 1;
  return /^(per|a|each|every)$/.test(word) && next === 'day' ? at + 2 : undefined;
}

/** The unit that starts at a word: "million barrels per day", "mmscfd", "US dollars per barrel". */
export function readUnitAt(question: Question, at: number): UnitRead | undefined {
  const first = scaleWords.get(textAt(question, at));
  let start = at;
  if (first) {
    start = at + 1 + Number(textAt(question, at + 1) === 'of');
    if (!goesOn(question, start)) return undefined;
  }
  const found = readBase(question, start);
  if (!found || (first && found.part.scale)) return undefined;
  const { base } = found.part;
  const scale = first ?? found.part.scale;
  const day = found.part.perDay ? found.end : readDay(question, found.end);
  const dimension = readUnit(base)?.dimension;
  const isAmount = dimension !== 'money' && dimension !== 'power';
  const price = dimension === 'money' ? readPer(question, found.end) : undefined;
  const perDay = isAmount && day !== undefined;
  return {
    unit: price ? `${write(base, scale)}/${price.per}` : write(base, scale, perDay),
    end: (price ?? (perDay ? { end: day } : found)).end,
    perDay,
    isAmount,
  };
}

function readBase(question: Question, at: number): { part: Part; end: number } | undefined {
  for (let length = longest; length > 0; length--) {
    const indexes = Array.from({ length }, (_, index) => at + index);
    if (
      !indexes
        .slice(1)
        .every((index) => goesOn(question, index) && !/\//.test(gapAt(question, index)))
    )
      continue;
    const base = byWords.get(indexes.map((index) => textAt(question, index)).join(' '));
    if (base) return { part: { base }, end: at + length };
  }
  const isBeforeDay = gapAt(question, at + 1) === '/' && /^(d|day)$/.test(textAt(question, at + 1));
  const part = readShort(textAt(question, at), isBeforeDay);
  return part && { part, end: at + 1 };
}

/** The names that conversion.ts reads: "Bscf/d", "million barrels a day", "US$". */
export function write(base: string, scale?: string, perDay = false): string {
  const short = base === 'cubic feet' && scale ? shortGasUnits[scale] : undefined;
  if (short) return perDay ? `${short}/d` : short;
  return `${scale ? `${scale} ` : ''}${base}${perDay ? ' a day' : ''}`;
}

const singular: Record<string, string> = {
  'cubic feet': 'cubic foot',
  'barrels of oil equivalent': 'barrel of oil equivalent',
};

/** "Per barrel", "/bbl", "per mscf", "a litre". Only an amount can be paid for. */
export function readPer(question: Question, at: number): { per: string; end: number } | undefined {
  if (!goesOn(question, at)) return undefined;
  const isSlash = gapAt(question, at) === '/';
  if (!isSlash && !/^(per|a|each|every)$/.test(textAt(question, at))) return undefined;
  const found = readUnitAt(question, isSlash ? at : at + 1);
  if (!found?.isAmount) return undefined;
  const { unit, end } = found;
  return { per: singular[unit] ?? unit.replace(/s$/, ''), end };
}

export interface Amount {
  value: number;
  unit?: string;
  end: number;
}

/** "1,700 kb/d", "1.7 million", "$80", "two million barrels a day". */
export function readAmount(question: Question, at: number): Amount | undefined {
  const money = byWords.get(textAt(question, at));
  const start = readUnit(money ?? '')?.dimension === 'money' ? at + 1 : at;
  const value = numberIn(question.tokens[start]);
  if (value === undefined || (start > at && !goesOn(question, start))) return undefined;
  const next = start + 1;
  const found = goesOn(question, next) ? readUnitAt(question, next) : undefined;
  if (start > at) {
    const scale = scaleWords.get(textAt(question, next));
    const end = next + Number(scale !== undefined);
    const price = readPer(question, end);
    const unit = write(money as string, scale) + (price ? `/${price.per}` : '');
    return { value, unit, end: price?.end ?? end };
  }
  if (found) return { value, unit: found.unit, end: found.end };
  const scale = goesOn(question, next) ? scaleWords.get(textAt(question, next)) : undefined;
  return scale ? { value: value * scaleSize(scale), end: next + 1 } : { value, end: next };
}

/** An amount that a figure of the site can have, and no year: "1.7 million", but not "$80". */
export const isFigure = ({ value, unit }: Amount): boolean =>
  unit
    ? readUnit(unit)?.dimension === 'volume'
    : !(Number.isInteger(value) && value >= 1900 && value < 2100);

const scaleSize = (scale: string) =>
  (({ thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 }) as Record<string, number>)[
    scale
  ] as number;

/** "Millions" or "thousands", without a unit after it. */
export const scaleAlone = (word: string): string | undefined =>
  word.endsWith('s') ? scaleWords.get(word) : undefined;

/** An amount in a question, with its place and the decimal places that were written. */
export interface WrittenAmount extends Amount {
  start: number;
  decimals: number;
}

/** All amounts of a question, without the numbers at the places that belong to something else. */
export function amountsIn(question: Question, others: readonly number[] = []): WrittenAmount[] {
  let after = 0;
  return question.tokens.flatMap(({ index }) => {
    const amount =
      index < after || others.includes(index) ? undefined : readAmount(question, index);
    if (!amount) return [];
    after = amount.end;
    const number = question.tokens.slice(index, after).find((token) => token.number !== undefined);
    const decimals = /\.(\d+)$/.exec(number?.surface ?? '')?.[1]?.length ?? 0;
    return { ...amount, start: index, decimals };
  });
}
