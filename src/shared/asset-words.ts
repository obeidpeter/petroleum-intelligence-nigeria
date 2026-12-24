// How the status and the capacity of a map record are written, on the map, in lists and in answers.
import { formatDate, formatNumber } from './format.ts';
import type { Entity } from './types.ts';

type Asset = Entity.Asset;
type Capacity = NonNullable<Asset['capacity']>;

export const statusNames: Readonly<Record<Asset['status'], string>> = {
  operating: 'Operating',
  commissioning: 'Starting up',
  'under-construction': 'Under construction',
  rehabilitation: 'Being restored',
  planned: 'Planned',
  idle: 'Not running',
  'not-stated': 'Status not stated',
};

/** "Operating, as of 30 November 2026". A status without a day has none in the sources. */
export const statusText = ({ status, statusAsOf }: Pick<Asset, 'status' | 'statusAsOf'>): string =>
  statusNames[status] + (statusAsOf ? `, as of ${formatDate(statusAsOf)}` : '');

/** "650,000 barrels per day", with as many decimals as the source has. */
export const capacityText = ({ value, unit }: Pick<Capacity, 'value' | 'unit'>): string =>
  `${formatNumber(value, `${value}`.split('.')[1]?.length ?? 0)} ${unit}`;

/** Whose figure a capacity is, and from which day. For a page without a date that is when it was read. */
export function basisText({ basis, asOf }: Pick<Capacity, 'basis' | 'asOf'>): string {
  const day = formatDate(asOf);
  const dated = basis.replace('this date', day);
  if (dated !== basis) return `${dated}.`;
  return /no date|undated/.test(basis) ? `${basis}. Read on ${day}.` : `${basis}, as of ${day}.`;
}

/** A facility that is not finished has a planned capacity, and no output. */
export const isAhead = ({ status }: Pick<Asset, 'status'>): boolean =>
  status === 'planned' || status === 'under-construction';
