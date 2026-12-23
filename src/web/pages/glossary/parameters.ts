import { oneOf, words } from '../../lib/query.ts';
import { units, type UnitId } from './conversion.ts';

/** The subjects of the terms, in the order of the field. */
export const categories = {
  production: 'Exploration and production',
  gas: 'Gas',
  products: 'Crude oil and products',
  units: 'Units',
  licensing: 'Licences and contracts',
  fiscal: 'Royalties, taxes and levies',
  institutions: 'Institutions and laws',
  safety: 'Safety and environment',
  business: 'Business and supply',
  data: 'Reading the figures',
};

/** The filters of the list. */
export const filters = {
  q: words({ longest: 60 }),
  category: oneOf({
    what: 'subject',
    options: { '': 'All subjects', ...categories },
    usual: '',
  }),
};

/** The converter. It checks the amount itself and says what is wrong beside the field. */
export const conversion = {
  amount: words({ longest: 24 }),
  unit: oneOf({
    what: 'unit',
    options: Object.fromEntries(
      Object.entries(units).map(([id, { many }]) => [id, many]),
    ) as Record<UnitId, string>,
    usual: 'barrels',
  }),
};
