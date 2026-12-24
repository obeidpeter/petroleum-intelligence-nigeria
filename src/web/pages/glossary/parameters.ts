import { formatAnySize } from '../../../shared/format.ts';
import { mostAmount, readAmount } from '../../lib/amounts.ts';
import { oneOf, onlyOne, quote, words, type Parameter } from '../../lib/query.ts';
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

export const amountRule = `It has to be a number from 0 to ${formatAnySize(mostAmount)}, such as 1,716.74.`;

/** The amount as it was written, so that the converter can say beside the field what is wrong. */
const amount: Parameter<string> & { longest: number } = {
  usual: '',
  longest: 24,
  read(asked) {
    const [word = ''] = asked;
    // The start of a long number is another number, so it is not cut.
    const value = word.length <= amount.longest ? word : '';
    if (value && readAmount(value) !== undefined) return onlyOne(asked, 'amount', value, value);
    return {
      value,
      notice: `The link gives ${quote(word)} as the amount to convert. ${amountRule}`,
    };
  },
  write: (value) => value,
};

export const conversion = {
  amount,
  unit: oneOf({
    what: 'unit',
    options: Object.fromEntries(
      Object.entries(units).map(([id, { many }]) => [id, many]),
    ) as Record<UnitId, string>,
    usual: 'barrels',
  }),
};
