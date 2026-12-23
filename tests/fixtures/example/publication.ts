// An example of a publication: a small file for one page. A real one is
// src/data/publish/<name>/index.ts and imports from '../publication.ts'.
import { creditFor, originOf, type Publication } from '../../../src/data/publish/publication.ts';

/** How much of the gas is exported, by month: [["2025-01", 95.8], ...]. */
export default ((data) => {
  const [gas, exports] = ['gas', 'gas-exports'].map((id) => {
    const series = data.series.find((item) => item.id === id);
    if (!series) throw new Error(`There is no series "${id}"`);
    return series;
  }) as [(typeof data.series)[number], (typeof data.series)[number]];
  const totals = new Map(gas.observations.map(({ period, value }) => [period, value]));
  // The credit names every source of the figures, and refuses a source that allows none.
  const releases = [gas, exports].flatMap(({ observations }) =>
    observations.map(({ release }) => release),
  );
  const sources = [exports.source, ...originOf(data, gas.source, releases).sources];
  const { credit, rule } = creditFor(data, sources, 'aggregates');
  return {
    'gas-export-share.json': {
      credit,
      rule,
      unit: '%',
      months: exports.observations.flatMap(({ period, value }) => {
        const total = totals.get(period);
        return value !== null && total ? [[period, Math.round((value / total) * 1000) / 10]] : [];
      }),
    },
  };
}) satisfies Publication;
