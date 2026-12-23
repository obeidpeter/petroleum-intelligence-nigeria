// Turns a figure from one unit into another, where that is exact. The factors are definitions: a
// barrel is 42 US gallons of 231 cubic inches, and a foot is 0.3048 metres. Nothing here estimates.
// Barrels become tonnes only with the density of the crude, and gas becomes energy only with its
// heating value, so those are refused, with the reason.
import { withoutNoise } from './measures.ts';

/** What a unit measures. Only two units that measure the same can be converted. */
type Dimension = 'volume' | 'mass' | 'energy' | 'equivalent' | 'power' | 'money' | 'count';

export interface UnitMeaning {
  dimension: Dimension;
  /** How many of the smallest unit of the dimension it is. */
  size: number;
  /** Oil is not counted in cubic feet here, nor gas in barrels. A cubic metre fits both. */
  substance?: 'liquid' | 'gas';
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

/** A scale alone, such as "million", with the unit that the figure has without its own scale. */
function completed(from: string, to: string): UnitMeaning | undefined {
  const scale = scales[to];
  const own = scale === undefined ? undefined : readUnit(from);
  if (!own || scale === undefined) return readUnit(to);
  const base = Object.values(bases).find(
    ({ dimension, substance, name, size }) =>
      dimension === own.dimension &&
      substance === own.substance &&
      name === own.name &&
      isPowerOfTen(own.size / size),
  );
  return base ? { ...own, size: base.size * scale } : undefined;
}

const isPowerOfTen = (value: number) => {
  const power = Math.log10(value);
  return power >= 0 && Math.abs(power - Math.round(power)) < 1e-9;
};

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
  const [a, b] = [readUnit(from), completed(from, to)];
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

/** Why a figure cannot be converted, as a sentence. Undefined when it can. */
export function whyNotConverted(from: string, to: string, days?: number): string | undefined {
  const [a, b] = [readUnit(from), completed(from, to)];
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
