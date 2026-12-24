// Where a fee stands on the page with the fee tables, for every page that names one.
import type { FeeName } from '../../shared/costs.ts';

/** The place of a row: <SiteLink to="fees" place={feePlace({ table, row })}>. */
export const feePlace = ({ table, row }: FeeName): string => `${table}-${row}`;
