// Where the gas of the newest month went.
import { formatPeriod } from '../../../shared/periods.ts';
import { breakDown, describeParts } from '../../../shared/parts.ts';
import { shownMeasures } from '../../../shared/shown.ts';
import { courseOf } from '../../../shared/summary.ts';
import { amountInWords, explainUnit } from '../../../shared/words.ts';
import type { BarsIslandProps } from '../../components/chart/bars.island.tsx';
import { partsProps } from '../../components/chart/chart-props.ts';
import type { Site } from '../../lib/site.ts';
import { measuresOf } from './newest.ts';

/** What happened to the gas, by the id of the measure and in words for a sentence. */
const ways: Readonly<Record<string, string>> = {
  'gas-field-use': 'used in the field',
  domestic: 'sold in Nigeria',
  'gas-exports': 'sold for export',
  'gas-flared': 'flared',
  'gas-shrinkage': 'lost to shrinkage',
};

export interface GasParts {
  title: string;
  /** The total in words and the share of each part. */
  sentence: string;
  /** What the unit of the bars means, and that of the volumes below them. */
  unit: string;
  bars: Omit<BarsIslandProps, 'openedOn'>;
}

/** Undefined when the total or all of its parts are not on record. */
export function gasParts(site: Site): GasParts | undefined {
  const total = shownMeasures(site).get('gas');
  const parts = measuresOf(site, Object.keys(ways));
  const newest = total && courseOf(total).newest;
  const split = newest && breakDown(total, parts, newest.period);
  if (!split || !parts.length) return undefined;
  const month = formatPeriod(split.period);
  const bars = partsProps(site, {
    id: 'gas-bars',
    title: 'Where the gas went',
    total: total.id,
    parts: parts.map(({ id }) => id),
    month: split.period,
  });
  if (!bars) return undefined;
  const { id, data, sources } = bars;
  const { printed } = data;
  const amount = amountInWords(split.value, total, { of: 'gas', about: true });
  const shares = describeParts(split.parts, (measure) => ways[measure.id] ?? measure.shortName);
  return {
    title: `Where the gas went in ${month}`,
    sentence: `Nigeria produced ${amount}: ${shares}.`,
    unit: [explainUnit(total), printed && explainUnit({ unit: printed.unit })]
      .filter(Boolean)
      .join(' '),
    bars: { id, data, sources },
  };
}
