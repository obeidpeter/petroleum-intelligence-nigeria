// Turns a figure from one unit into another.
//
// convert() is for the figures of this site and never estimates. Its factors are definitions: a
// barrel is 42 US gallons of 231 cubic inches, and a foot is 0.3048 metres. Barrels become tonnes
// only with the density of the crude, and gas becomes energy only with its heating value, so those
// are refused, with the reason.
//
// convertRounded() is for the amount that a reader types into a converter. It takes the factors of a
// published table, which also has averages for those two, and says when a result is rounded.
import { withoutNoise } from './measures.ts';

/** An amount of a liquid never turns into an amount of gas. */
export type Substance = 'liquid' | 'gas';

/** What a unit measures. Only two units that measure the same can be converted. */
type Dimension = 'volume' | 'mass' | 'energy' | 'equivalent' | 'power' | 'money' | 'count';

export interface UnitMeaning {
  dimension: Dimension;
  /** How many of the smallest unit of the dimension it is. */
  size: number;
  /** Oil is not counted in cubic feet here, nor gas in barrels. A cubic metre fits both. */
  substance?: Substance;
  /** Which money, or what is counted. Two of them never convert. */
  name?: string;
  /** "day" for a daily rate, "barrel" for a price per barrel. */
  per?: string;
}

const cubicFoot = 0.3048 ** 3 * 1000;
const gallon = 231 * 0.0254 ** 3 * 1000;

/** The units in the plural, as they are written after a figure. Volumes are in litres. */
const bases: Record<string, Omit<UnitMeaning, 'per'>> = {
  barrels: { dimension: 'volume', size: 42 * gallon, substance: 'liquid' },
  gallons: { dimension: 'volume', size: gallon, substance: 'liquid' },
  litres: { dimension: 'volume', size: 1, substance: 'liquid' },
  'cubic metres': { dimension: 'volume', size: 1000 },
  'cubic feet': { dimension: 'volume', size: cubicFoot, substance: 'gas' },
  tonnes: { dimension: 'mass', size: 1000 },
  kilograms: { dimension: 'mass', size: 1 },
  joules: { dimension: 'energy', size: 1 },
  BTU: { dimension: 'energy', size: 1055.05585262 },
  'kilowatt hours': { dimension: 'energy', size: 3.6e6 },
  'megawatt hours': { dimension: 'energy', size: 3.6e9 },
  'gigawatt hours': { dimension: 'energy', size: 3.6e12 },
  kilowatts: { dimension: 'power', size: 1e3 },
  megawatts: { dimension: 'power', size: 1e6 },
  'barrels of oil equivalent': { dimension: 'equivalent', size: 1 },
  US$: { dimension: 'money', size: 1, name: 'US$' },
  naira: { dimension: 'money', size: 1, name: 'naira' },
  euros: { dimension: 'money', size: 1, name: 'euros' },
  pounds: { dimension: 'money', size: 1, name: 'pounds' },
  rigs: { dimension: 'count', size: 1, name: 'rigs' },
  days: { dimension: 'count', size: 1, name: 'days' },
  '%': { dimension: 'count', size: 1, name: '%' },
};

const scales: Record<string, number> = {
  thousand: 1e3,
  million: 1e6,
  billion: 1e9,
  trillion: 1e12,
};

/** Units with a short way to write them. */
const short: Record<string, string> = {
  'kb/d': 'thousand barrels a day',
  'mb/d': 'million barrels a day',
  'm b/d': 'million barrels a day',
  Mscf: 'thousand cubic feet',
  MMSCF: 'million cubic feet',
  Bscf: 'billion cubic feet',
  Tscf: 'trillion cubic feet',
};

/** Units that are written in the short way whatever the visitor wrote. */
export const shortGasUnits: Readonly<Record<string, string>> = {
  thousand: 'Mscf',
  million: 'MMSCF',
  billion: 'Bscf',
  trillion: 'Tscf',
};

/**
 * Reads a unit the way data/ and the assistant write it: "kb/d", "million barrels a day", "MMSCF",
 * "Bscf/d", "US$/barrel". Undefined when it is not known.
 */
export function readUnit(text: string): UnitMeaning | undefined {
  const [whole = '', per] = splitRate(short[text] ?? text);
  const long = short[whole] ?? whole;
  const [scale = '', ...rest] = long.split(' ');
  const base = bases[long] ?? bases[rest.join(' ')];
  if (!base) return undefined;
  const factor = bases[long] ? 1 : scales[scale];
  return factor === undefined
    ? undefined
    : { ...base, size: base.size * factor, ...(per ? { per } : {}) };
}

/** "Bscf/d" and "litres a day" are a unit and "day". "US$/barrel" is money and "barrel". */
function splitRate(text: string): [unit: string, per: string | undefined] {
  const [, unit, day, other] = /^(.+?)(?:( a day|\/d)|\/([a-z ]+))$/.exec(text) ?? [];
  return unit === undefined ? [text, undefined] : [unit, day ? 'day' : other];
}

/** "Million barrels a day" for "m b/d", and "billion cubic feet a day" for "Bscf/d". */
export function unitInWords(unit: string): string {
  const [whole, per] = splitRate(unit);
  return short[unit] ?? (short[whole] && per === 'day' ? `${short[whole]} a day` : unit);
}

/** The name of the unit without a scale: "barrels" for kb/d. */
const baseOf = ({ dimension, substance, name, size }: UnitMeaning): string | undefined =>
  Object.entries(bases).find(
    ([, base]) =>
      dimension === base.dimension &&
      substance === base.substance &&
      name === base.name &&
      isPowerOfTen(size / base.size),
  )?.[0];

const isPowerOfTen = (value: number) => {
  const power = Math.log10(value);
  return power >= 0 && Math.abs(power - Math.round(power)) < 1e-9;
};

/** "Million barrels a day", and "Bscf/d" for a billion cubic feet a day. */
const written = (scale: string, base: string, per?: string): string => {
  const unit = (base === 'cubic feet' ? shortGasUnits[scale] : undefined) ?? `${scale} ${base}`;
  return per === 'day' ? perDay(unit) : per ? `${unit}/${per}` : unit;
};

/** The daily rate of a volume: "litres a day", "Bscf/d". */
export const perDay = (unit: string): string =>
  Object.values(shortGasUnits).includes(unit) ? `${unit}/d` : `${unit} a day`;

/**
 * The name of a unit to convert to. A scale alone takes the rest from the unit of the figure, so
 * "million" for a figure in kb/d is "million barrels a day".
 */
export function fullUnit(from: string, to: string): string {
  const own = scales[to] === undefined ? undefined : readUnit(from);
  const base = own && baseOf(own);
  return base ? written(to, base, own.per) : to;
}

/** From here on a number is hard to read: 1,716,740 barrels are not, and 272,939,000 litres are. */
const large = 1e7;

/** A unit with a scale, when the figures would be too long without: "million litres a day". */
export function readableUnit(unit: string, largest: number): string {
  const meaning = readUnit(unit);
  const base = meaning && baseOf(meaning);
  if (!base || meaning.size !== bases[base]?.size || Math.abs(largest) < large) return unit;
  const size = Math.abs(largest);
  return written(size < 1e9 ? 'million' : size < 1e12 ? 'billion' : 'trillion', base, meaning.per);
}

/** Why two units do not convert, for the replies. */
const reasons = {
  density:
    'A volume of oil or gas becomes a weight only with its density, which the source does not give.',
  energy:
    'A volume of gas or oil becomes energy, or oil equivalent, only with its heating value, which the source does not give.',
  liquid:
    'The figures are for gas, which is counted in cubic feet or cubic metres. Barrels, litres and gallons are for liquids.',
  gas: 'The figures are for a liquid, which is counted in barrels, litres or cubic metres. Cubic feet are used for gas here.',
  money:
    'An amount of oil or gas becomes money only with a price, which is not part of these figures.',
  exchange:
    'One currency becomes another only with an exchange rate, which this site does not have.',
  days: 'A daily rate becomes a volume, and a volume a daily rate, only with the number of days.',
};

/**
 * Converts a figure, or returns undefined when there is no exact way. `days` is the number of days
 * that the figure is for. It is needed between a daily rate and a volume.
 */
export function convert(
  value: number,
  from: string,
  to: string,
  days?: number,
): number | undefined {
  const [a, b] = [readUnit(from), readUnit(fullUnit(from, to))];
  if (!a || !b || obstacleBetween(a, b)) return undefined;
  const factor = a.per === b.per ? 1 : a.per === 'day' ? days : days && 1 / days;
  return factor ? withoutNoise((value * a.size * factor) / b.size) : undefined;
}

function obstacleBetween(
  a: UnitMeaning,
  b: UnitMeaning,
): keyof typeof reasons | 'different' | undefined {
  const either = (dimension: Dimension) => a.dimension === dimension || b.dimension === dimension;
  if (a.dimension !== b.dimension) {
    if (either('money')) return 'money';
    if (either('mass') && either('volume')) return 'density';
    if (either('energy') || either('equivalent')) return 'energy';
    return 'different';
  }
  if (a.substance && b.substance && a.substance !== b.substance)
    return b.substance === 'liquid' ? 'liquid' : 'gas';
  if (a.name !== b.name) return a.dimension === 'money' ? 'exchange' : 'different';
  // A price per barrel is no price per litre here, and a rate is only ever per day.
  const isRate = ({ per }: UnitMeaning) => per === undefined || per === 'day';
  return a.per === b.per || (isRate(a) && isRate(b)) ? undefined : 'different';
}

const singular: Record<string, string> = {
  barrels: 'barrel',
  gallons: 'gallon',
  litres: 'litre',
  'cubic metres': 'cubic metre',
  'cubic feet': 'cubic foot',
  tonnes: 'tonne',
  kilograms: 'kilogram',
};

/**
 * The factor between two units that are not only of another scale: "One barrel is 158.987 litres."
 * Undefined for all others.
 */
export function factorText(from: string, to: string): string | undefined {
  const [a, b] = [from, to].map((unit) => {
    const meaning = readUnit(unit);
    return meaning && baseOf(meaning);
  });
  const [one, factor] = [singular[a ?? ''], a && b ? convert(1, a, b) : undefined];
  if (a === b || !one || !b || factor === undefined) return undefined;
  const number = Number(factor.toPrecision(6)).toLocaleString('en', { maximumFractionDigits: 9 });
  // The gallon of the United Kingdom is a fifth larger.
  return `One ${one} is ${number} ${b === 'gallons' ? 'US gallons' : b}.`;
}

/** Why a figure cannot be converted, as a sentence. Undefined when it can. */
export function whyNotConverted(from: string, to: string, days?: number): string | undefined {
  const [a, b] = [readUnit(from), readUnit(fullUnit(from, to))];
  if (!a || !b)
    return `This site cannot convert "${a ? to : from}", because it is not a unit it knows.`;
  const obstacle = obstacleBetween(a, b);
  if (obstacle === 'different') return `Figures in ${from} cannot be turned into ${to}.`;
  if (obstacle) return reasons[obstacle];
  return a.per === b.per || days ? undefined : reasons.days;
}

/** The decimal places for a converted figure, so that about four digits are left. */
export function digitsFor(value: number): number {
  const size = Math.abs(value);
  return size === 0 ? 0 : Math.min(4, Math.max(0, 3 - Math.floor(Math.log10(size))));
}

// ---------- With the factors of a published table ----------
// They stand in the table of conversion factors of the U.S. Geological Survey, pages CF-4 and CF-5.
// It gives three digits, so a result has three as well.

const barrel = 0.159;
const foot = 1 / 35.3;
/** For crude oil of average density. */
export const barrelsInTonne = 7.33;
/** By energy. The survey chose this factor for its assessment of the world. */
export const cubicFeetInBarrel = 6000;

/** The cubic metres in one of each unit. What is not here has no factor in the table. */
const cubicMetres: Record<Substance, Record<string, number>> = {
  liquid: {
    barrels: barrel,
    litres: 1e-3,
    'cubic metres': 1,
    'cubic feet': foot,
    tonnes: barrelsInTonne * barrel,
  },
  gas: {
    'cubic feet': foot,
    'cubic metres': 1,
    'barrels of oil equivalent': cubicFeetInBarrel * foot,
  },
};

export interface Rounded {
  value: number;
  /** False when the value is rounded to three digits. */
  exact: boolean;
}

/**
 * Converts an amount of a liquid or of gas, or returns undefined when the table has no factor for
 * it. Tonnes are tonnes of crude oil.
 */
export function convertRounded(
  value: number,
  substance: Substance,
  from: string,
  to: string,
): Rounded | undefined {
  const [a, b] = [from, to].map((unit) => {
    const meaning = readUnit(unit);
    const name = (meaning && !meaning.per && baseOf(meaning)) || '';
    const [size, one] = [cubicMetres[substance][name], bases[name]?.size];
    // How many it is of the unit in the table: 1000 for "thousand barrels".
    return meaning && size && one ? size * Math.round(meaning.size / one) : undefined;
  });
  if (!a || !b) return undefined;
  const result = withoutNoise((value * a) / b);
  // Units that differ by tens only are multiples of each other, so nothing is rounded.
  const exact = isPowerOfTen(a / b) || isPowerOfTen(b / a);
  return { value: exact ? result : Number(result.toPrecision(3)), exact };
}
