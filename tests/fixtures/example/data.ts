// The files of the example that are written by hand. The command fills in the figures.
import type { DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles } from '../data.ts';

/** A series without figures. The command adds them, so "observations" is left out. */
const exports: Omit<Entity.Series, 'observations'> = {
  id: 'gas-exports',
  name: 'Exported gas',
  shortName: 'Exported gas',
  group: 'Test group',
  aliases: ['gas sold abroad'],
  unit: 'MMSCF',
  quantity: 'volume',
  frequency: 'monthly',
  geography: 'NG',
  grain: 'national',
  source: 'gas',
  description: 'Gas sold abroad, for tests.',
  method: 'The newest month is provisional.',
  partOf: 'gas',
  display: { unit: 'Bscf/d', divisor: 1000, digits: 3, perDay: true, order: 5 },
  cadence: { lagDays: 10 },
};

/** A table without rows. The command adds them, with the months they cover and the release. */
const buyers: Omit<Entity.Table, 'covers' | 'asOf' | 'checkedOn' | 'release'> = {
  id: 'gas-buyers',
  title: 'Buyers of gas by type',
  shortTitle: 'Gas buyers',
  group: 'Test group',
  aliases: [],
  source: 'gas',
  description: 'How many buyers there are of each type, for tests.',
  notes: [],
  columns: [
    { id: 'type', label: 'Type', type: 'text' },
    { id: 'number', label: 'Buyers', type: 'number' },
  ],
  rows: [],
};

const balance: Entity.Balance = {
  id: 'gas-use',
  title: 'Domestic sales and exports make up the gas',
  total: 'gas',
  parts: ['domestic', 'gas-exports'],
  tolerance: { absolute: 0.01 },
  exceptions: [],
};

const news: Entity.Change = {
  id: '2025-04-02-gas-exports',
  date: '2025-04-02',
  kind: 'data',
  title: 'Exported gas is new',
  text: 'The site now shows how much gas is exported in each month.',
  links: ['explore/gas-exports'],
};

/** The made-up data of the other tests with the example, before its first figures are loaded. */
export function makeExampleFiles(): DataFiles {
  const files = makeFiles();
  // The example loads these two series as well, so their figures must be from the same file.
  for (const id of ['gas', 'domestic'])
    change<Entity.Series>(files, `series/${id}.json`, (series) => (series.observations = []));
  return Object.assign(
    files,
    structuredClone({
      'series/gas-exports.json': exports,
      'tables/gas-buyers.json': buyers,
      'balances/gas-use.json': balance,
      'changes/2025-04-02-gas-exports.json': news,
    }),
  );
}
