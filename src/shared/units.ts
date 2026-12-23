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
