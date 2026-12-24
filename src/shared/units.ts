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

/** The unit of the pages for one in which a publisher prints. */
export interface PageUnit {
  unit: string;
  /** A figure of the publisher times this is the one of the pages. */
  factor: number;
  /** Only a short way to write the same unit, so a reader need not be told about it. */
  isShort?: boolean;
}

/**
 * Two publishers can give one kind of quantity in two units. The pages use one, so that their
 * figures stand on one axis and can be compared. A unit of many words gets a short form, which
 * leaves room for the figures.
 */
const pageUnits: Readonly<Record<string, PageUnit>> = {
  'mb/d': { unit: 'kb/d', factor: 1000 },
  'billion cubic feet a day': { unit: 'Bscf/d', factor: 1 },
  'million litres a day': { unit: 'm litres/d', factor: 1, isShort: true },
  'thousand tonnes a day': { unit: 'kt/d', factor: 1, isShort: true },
};

/**
 * The daily average for a volume whose record does not ask for one, so that a small part of the gas
 * does not stand in another unit than the large ones.
 */
const dailyUnits: Readonly<Record<string, { unit: string; divisor: number; digits: number }>> = {
  MMSCF: { unit: 'Bscf/d', divisor: 1000, digits: 3 },
};

export const dailyUnitOf = (unit: string) =>
  Object.hasOwn(dailyUnits, unit) ? dailyUnits[unit] : undefined;

export const pageUnitOf = (unit: string): PageUnit | undefined =>
  Object.hasOwn(pageUnits, unit) ? pageUnits[unit] : undefined;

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
  'm litres/d': { noun: 'litres', size: 1e6, per: 'a day' },
  'thousand tonnes a day': { noun: 'tonnes', size: 1e3, per: 'a day' },
  'kt/d': { noun: 'tonnes', size: 1e3, per: 'a day' },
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
  'm litres/d': 'million litres a day',
  'kt/d': 'thousand tonnes a day',
  'US$/barrel': 'US dollars a barrel',
};

/** An abbreviation in full: "thousand barrels a day" for "kb/d". Other units are returned as they are. */
export const spellOutUnit = (unit: string): string =>
  Object.hasOwn(abbreviations, unit) ? (abbreviations[unit] ?? unit) : unit;
