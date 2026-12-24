// Figures, changes and missing values in words. Pages and the assistant take their wording from
// here, so that the same thing is said in the same way everywhere. Sentences and titles round a
// figure and write its unit out. Tables, readouts and citations give it as it is published.
import type { Comparison } from './change.ts';
import { statusWords } from './coverage.ts';
import {
  formatAnySize,
  formatChange,
  formatMoney,
  formatNumber,
  formatPercentChange,
  formatQuantity,
  formatShare,
} from './format.ts';
import { withoutNoise, type Measure } from './measures.ts';
import { formatPeriod } from './periods.ts';
import type { ShownMeasure, ShownMonth } from './shown.ts';
import { spellOutUnit, wordsOfUnit } from './units.ts';

// ---------- Names ----------

/**
 * The name of a measure inside a sentence: "crude oil", but "LPG supply" and "Bonny Light". Only
 * for measures. The names of places, companies and terms keep their capital: "Bonga field".
 */
export const nameInText = ({ shortName }: Pick<Measure, 'shortName'>): string =>
  /^\p{Lu}(?=\p{Ll}*(?: \P{Lu}| ?$))/u.test(shortName)
    ? shortName.charAt(0).toLowerCase() + shortName.slice(1)
    : shortName;

/** "oil & gas fields": the label of a map layer inside a sentence. "LNG plants" stays as it is. */
export const labelInText = (label: string): string =>
  label.replace(/^\p{Lu}(?!\p{Lu})/u, (sign) => sign.toLowerCase());

export const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "Oil and condensate, November 2026": what a figure is about, and for which months. */
export const headline = (subject: string, period: string): string =>
  `${upperFirst(subject)}${period ? `, ${period}` : ''}`;

/** A complete question about one figure. The assistant understands it as it is. */
export const questionFor = (measure: Pick<Measure, 'shortName'>, month?: string): string =>
  month
    ? `What is the figure for ${nameInText(measure)} in ${formatPeriod(month)}?`
    : `What is the latest figure for ${nameInText(measure)}?`;

// ---------- Rounded figures for sentences and titles ----------

/** What the functions below need to know about a measure. */
export type Unitful = Pick<Measure, 'unit' | 'digits'>;

interface AmountOptions {
  /** What is counted, for a unit such as barrels: "1.72 million barrels of oil a day". */
  of?: string;
  /** Puts "about" before a figure that was rounded. */
  about?: boolean;
}

/**
 * A figure for a sentence or a title: "1.72 million barrels a day", "31 rigs", "7.5%" or
 * "US$127.27 a barrel". It is rounded to within 1%, except shares and prices.
 */
export const amountInWords = (value: number, unit: Unitful, options?: AmountOptions): string =>
  amountsInWords([value], unit, options)[0] as string;

/** Several figures for one sentence. They are rounded alike, and two that differ stay different. */
export function amountsInWords(
  values: readonly number[],
  { unit, digits }: Unitful,
  { of, about }: AmountOptions = {},
): string[] {
  const words = wordsOfUnit(unit);
  if (!words)
    return values.map((value) => {
      if (unit === '%') return formatShare(value);
      if (unit === 'US$/barrel') return `${formatMoney(value, 'USD')} a barrel`;
      return formatQuantity(value, unit, digits);
    });
  const { noun, size, per } = words;
  const exact = values.map((value) => withoutNoise(value * size));
  return roundAlike(exact, exponentOf(size) - digits).map((amount, index) =>
    [
      ...(about && amount !== exact[index] ? ['about'] : []),
      formatAnySize(amount),
      amount === 1 ? noun.replace(/s$/, '') : noun,
      ...(of ? ['of', of] : []),
      ...(per ? [per] : []),
    ].join(' '),
  );
}

/** The place of the first digit as a power of ten: 3 for 1,716 and −2 for 0.042. */
const exponentOf = (value: number): number => Number(value.toExponential().split('e')[1]);

/** Rounds to a place: 3 is thousands and −1 is tenths. */
function roundTo(value: number, place: number): number {
  const step = 10 ** Math.abs(place);
  return withoutNoise(
    place < 0 ? Math.round(value * step) / step : Math.round(value / step) * step,
  );
}

/** `finest` is the last place that the publisher prints. */
function roundAlike(values: readonly number[], finest: number): number[] {
  const sizes = values.map(Math.abs).filter((size) => size > 0);
  if (!sizes.length) return [...values];
  // Half a step is at most 1% of the smallest figure. A much larger one gets three digits.
  const shared = exponentOf(Math.min(...sizes) * 0.02);
  const round = (more: number) =>
    values.map((value) => {
      const own = value ? exponentOf(value) - 2 : shared;
      return roundTo(value, Math.max(finest, Math.max(shared, own) - more));
    });
  const different = new Set(values).size;
  let more = 0;
  while (
    new Set(round(more)).size < different &&
    Math.max(...sizes.map(exponentOf)) - more > finest
  )
    more++;
  return round(more);
}

// ---------- One figure as it is published ----------

/** "1,716.74 kb/d in November 2026, provisional", or "not published yet for December 2026". */
export function describeFigure(
  { period, value, status }: Pick<ShownMonth, 'period' | 'value' | 'status'>,
  { unit, digits }: Unitful,
): string {
  const month = formatPeriod(period);
  return value === null
    ? `${statusWords[status]} for ${month}`
    : `${formatQuantity(value, unit, digits)} in ${month}, ${statusWords[status]}`;
}

/**
 * What a citation says about one figure: "Oil and condensate, November 2026: 1,716.74 kb/d,
 * provisional". A daily average that this site works out follows the volume that is published.
 */
export function stateFigure(
  { name, unit, digits, published }: ShownMeasure,
  { period, value, status, published: volume }: ShownMonth,
): string {
  const subject = headline(name, formatPeriod(period));
  if (value === null) return `${subject}: ${statusWords[status]}`;
  const figure = formatQuantity(value, unit, digits);
  const text =
    published && volume !== undefined
      ? `${formatQuantity(volume, published.unit, published.digits)}, which is ${figure}`
      : figure;
  return `${subject}: ${text}, ${statusWords[status]}`;
}

/**
 * What a short unit means, for the place where a page first uses it: "kb/d is thousand barrels a
 * day.". Undefined for a unit that needs no explanation, such as "rigs".
 */
export function explainUnit({
  unit,
  published,
}: Pick<ShownMeasure, 'unit' | 'published'>): string | undefined {
  const full = spellOutUnit(unit);
  if (full === unit) return undefined;
  return `${unit} is ${full}${published ? ': the volume of the month divided by its days' : ''}.`;
}

/** The same for several measures, each unit once. */
export const explainUnits = (
  measures: readonly Pick<ShownMeasure, 'unit' | 'published'>[],
): string[] =>
  [...new Set(measures.map(({ unit }) => unit))].flatMap((unit) => {
    const own = measures.filter((measure) => measure.unit === unit);
    const [first] = own;
    // Only true for all of them when each is worked out like this.
    const isSame = own.every(({ published }) => published);
    return explainUnit({ unit, ...(isSame && first?.published ? first : {}) }) ?? [];
  });

/**
 * How the figures of the pages follow from what the publisher prints, when it uses another unit:
 * a sentence for the margin. Undefined when the pages show the figures as they are printed.
 */
export function explainPrinted({
  published,
  printed,
}: Pick<ShownMeasure, 'published' | 'printed'>): string | undefined {
  if (published) return 'A daily average is the volume of the month divided by its days.';
  if (!printed) return undefined;
  const { unit, factor } = printed;
  if (factor === 1)
    return `The publisher writes “${unit}”, without the word “standard”. The pages show it in the unit of the other gas figures.`;
  return `The publisher prints ${unit}, which is ${spellOutUnit(unit)}. The pages show it in the unit of the other oil figures.`;
}

// ---------- Changes ----------

/**
 * "up 29.03 kb/d (1.7%)", "down 0.4 percentage points" or "unchanged". A change of a percentage is
 * in percentage points, because "5%" could mean a twentieth of it.
 */
export function changeText(
  { by, percent }: { by: number; percent?: number },
  { unit, digits }: Unitful,
  percentDigits = 1,
): string {
  if (by === 0) return 'unchanged';
  const size = changeSize(formatNumber(Math.abs(by), digits), unit);
  const share =
    unit === '%' || percent === undefined
      ? ''
      : ` (${formatShare(Math.abs(percent), percentDigits)})`;
  return `${by > 0 ? 'up' : 'down'} ${size}${share}`;
}

const changeSize = (number: string, unit: string) =>
  `${number} ${unit === '%' ? 'percentage points' : unit}`;

/** For a sentence: "up 29.03 kb/d (1.7%) from October 2026". */
export const describeChange = (comparison: Comparison, unit: Unitful): string =>
  withMonth(comparison, unit, (change) => changeText(change, unit));

/**
 * For a table or a line below a figure whose unit stands beside it: "+29.03 (+1.7%) from October
 * 2026", "−0.4 percentage points from July 2026", or that there is no figure to compare with.
 */
export const formatComparison = (comparison: Comparison, unit: Unitful): string =>
  withMonth(comparison, unit, ({ by, percent }) => {
    const size = formatChange(by, unit.digits);
    if (unit.unit === '%') return changeSize(size, '%');
    return percent === undefined ? size : `${size} (${formatPercentChange(percent)})`;
  });

function withMonth(
  { from, by, percent }: Comparison,
  { digits }: Unitful,
  say: (change: { by: number; percent?: number }) => string,
): string {
  const month = formatPeriod(from);
  if (by === null) return `no figure for ${month} to compare with`;
  if (by === 0) return `unchanged from ${month}`;
  // "+0.00" would look like a mistake.
  if (!/[1-9]/.test(formatNumber(by, digits))) return `almost unchanged from ${month}`;
  return `${say({ by, ...(percent === undefined ? {} : { percent }) })} from ${month}`;
}

// ---------- Values that are not there ----------

/** Why something is not shown. Each reason has its own words, because each means something else. */
export type MissingReason =
  /** The publisher has not published it yet. */
  | 'not-published'
  /** The publisher's file covers the month and has no figure that can be used. */
  | 'left-out'
  /** No source gives it. */
  | 'not-stated'
  /** The terms of the publisher do not let this site repeat it. Link to where it can be read. */
  | 'not-allowed'
  /** This site does not deal with it. */
  | 'not-covered';

/** For a cell or a value in the margin. */
export const missingWords: Record<MissingReason, string> = {
  'not-published': statusWords.not_yet_published,
  'left-out': statusWords.missing,
  'not-stated': 'not stated',
  'not-allowed': 'not repeated here',
  'not-covered': 'not on this site',
};

/**
 * The same as a sentence: "The sources do not state the capacity." `what` stands inside a sentence
 * and is one thing: "the capacity", "a figure for 2026".
 */
export function describeMissing(reason: MissingReason, what: string): string {
  switch (reason) {
    case 'not-published':
      return `The publisher has not published ${what} yet.`;
    case 'left-out':
      return `The publisher gives no usable figure for ${what}.`;
    case 'not-stated':
      return `The sources do not state ${what}.`;
    case 'not-allowed':
      return `The terms of the publisher do not allow this site to repeat ${what}.`;
    case 'not-covered':
      return `This site does not cover ${what}.`;
  }
}
