// Figures for the examples in the gallery. They were published, but the sheet does not follow later corrections.
import type { MonthStatus } from '../../shared/measures.ts';
import { addMonths } from '../../shared/periods.ts';

export interface ExampleMonth {
  period: string;
  value: number | null;
  status: MonthStatus;
}

/** Months from `start` on. `provisional` is the first month that can still change. */
function row(start: string, values: readonly (number | null)[], provisional = '9'): ExampleMonth[] {
  return values.map((value, index) => {
    const period = addMonths(start, index);
    if (value === null) return { period, value, status: 'missing' };
    return { period, value, status: period < provisional ? 'reported' : 'provisional' };
  });
}

/** Oil and condensate, kb/d. */
export const oil = row(
  '2024-01',
  [
    1643.671, 1539.609, 1438.129, 1447.435, 1468.57, 1500.199, 1533.698, 1570.681, 1544.29,
    1538.129, 1690.485, 1667.56, 1737.48, 1671.953, 1603.776, 1683.307, 1657.435, 1697.045,
    1712.282, 1631.613, 1581.181, 1597.199, 1599.054, 1544.345, 1627.46, 1483.95, 1546.09, 1663.41,
    1700.8, 1735.4, 1670.89, 1677.77, 1717.03, 1687.71, 1716.74,
  ],
  '2026-01',
);

/** Active rigs. The publisher printed no count for November and December 2025. */
export const rigs = row('2024-01', [
  29,
  30,
  30,
  28,
  30,
  37,
  38,
  38,
  37,
  38,
  31,
  35,
  36,
  36,
  34,
  38,
  41,
  43,
  43,
  41,
  40,
  40,
  null,
  null,
  40,
  22,
  31,
]);

/** Days that the petrol stock would last. */
export const petrolStock = row(
  '2024-10',
  [
    19.9, 18.4, 22.8, 19.5, 17.1, 17.5, 17.3, 15.2, 17.8, 18.8, 17.3, 16.9, 11.1, 16.5, 29.3, 33,
    30.8, 21.2, 17.7, 16.2, 19.6, 22.4, 22.9, 23.9, 21.8, 21.3,
  ],
  '2026-11',
);

/** Petrol received, in million litres a day. */
export const petrolSupply = row(
  '2024-08',
  [
    44.6, 54.2, 47.5, 56, 52.3, 43.7, 52.3, 51.6, 50.2, 57.1, 50.7, 52.6, 46.2, 39.7, 46, 71.5,
    74.2, 64.9, 32.4, 40.1, 44.4, 47.4, 50.6, 45.5, 50.5, 38.7, 46.9, 53.4,
  ],
  '2026-11',
);

export const nuprcOil = {
  id: 'oil',
  name: 'NUPRC, national oil production',
  url: 'https://www.nuprc.gov.ng/reports/oil-production-report',
};
export const nuprcGas = {
  id: 'gas',
  name: 'NUPRC, gas production status',
  url: 'https://www.nuprc.gov.ng/reports/gas-production-status-report',
};
export const nuprcRigs = {
  id: 'nuprc-rig-disposition',
  name: 'NUPRC, rig disposition',
  url: 'https://www.nuprc.gov.ng/reports/rig-disposition-report',
};
export const factsheet = {
  id: 'nmdpra-monthly-factsheet',
  name: 'NMDPRA, monthly factsheet',
  url: 'https://www.nmdpra.gov.ng/OilGasData',
};
