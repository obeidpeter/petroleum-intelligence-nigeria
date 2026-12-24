import { daysInMonth } from './periods.ts';

export interface Quantity {
  value: number;
  unit: string;
}

/** True for a daily rate such as "kb/d". Rates of different months must not be added up. */
export const isDailyRate = (unit: string): boolean => unit.endsWith('/d');

/** The daily average of a volume recorded for a whole month. */
export const dailyAverage = (volume: number, period: string): number =>
  volume / daysInMonth(period);

/** The volume of a whole month at a daily rate. */
export const monthTotal = (rate: number, period: string): number => rate * daysInMonth(period);

/** The larger daily unit used for headline figures. A unit without one is returned unchanged. */
export function headlineQuantity({ value, unit }: Quantity, period: string): Quantity {
  if (unit === 'kb/d') return { value: value / 1000, unit: 'm b/d' };
  if (unit === 'MMSCF') return { value: dailyAverage(value / 1000, period), unit: 'Bscf/d' };
  return { value, unit };
}

/** A unit in words, taken apart so that a figure can be written out: "1.72 million barrels a day". */
export interface UnitWords {
  /** What is counted. */
  noun: string;
  /** How many of them one unit is. */
  size: number;
  /** What stands after the noun: "a day". */
  per?: string;
}

const barrels = { noun: 'barrels', per: 'a day' };

/** Percent and prices are missing, because their figures are not written as a number and a noun. */
const unitWords: Readonly<Record<string, UnitWords>> = {
  'kb/d': { ...barrels, size: 1e3 },
  'mb/d': { ...barrels, size: 1e6 },
  'm b/d': { ...barrels, size: 1e6 },
  MMSCF: { noun: 'cubic feet', size: 1e6 },
  'MMSCF/d': { noun: 'cubic feet', size: 1e6, per: 'a day' },
  'Bscf/d': { noun: 'cubic feet', size: 1e9, per: 'a day' },
  'million litres a day': { noun: 'litres', size: 1e6, per: 'a day' },
  'thousand tonnes a day': { noun: 'tonnes', size: 1e3, per: 'a day' },
  days: { noun: 'days', size: 1 },
  rigs: { noun: 'rigs', size: 1 },
};

export const wordsOfUnit = (unit: string): UnitWords | undefined =>
  Object.hasOwn(unitWords, unit) ? unitWords[unit] : undefined;

/** The units that are abbreviations. The others say themselves what they mean. */
const abbreviations: Readonly<Record<string, string>> = {
  'kb/d': 'thousand barrels a day',
  'mb/d': 'million barrels a day',
  'm b/d': 'million barrels a day',
  MMSCF: 'million standard cubic feet',
  'MMSCF/d': 'million standard cubic feet a day',
  'Bscf/d': 'billion standard cubic feet a day',
  'US$/barrel': 'US dollars a barrel',
};

/** An abbreviation in full: "thousand barrels a day" for "kb/d". Other units are returned as they are. */
export const spellOutUnit = (unit: string): string =>
  Object.hasOwn(abbreviations, unit) ? (abbreviations[unit] ?? unit) : unit;
