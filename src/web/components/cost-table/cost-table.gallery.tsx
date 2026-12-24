import type { GalleryEntry } from '../../gallery/entry.ts';
import { TextField } from '../field/field.tsx';
import { CostTable } from './cost-table.tsx';

const naira = (low: number, high = low) => ({ currency: 'NGN' as const, low, high });
const dollars = (amount: number) => ({ currency: 'USD' as const, low: amount, high: amount });

export default {
  title: 'Cost table',
  about:
    'Costs in groups that are never mixed. A sum says what it leaves out, and naira and dollars have a line each.',
  wide: true,
  examples: [
    {
      name: 'Set by law, in some cases, and to be quoted',
      content: (
        <CostTable
          caption="An example of costs"
          groups={[
            {
              id: 'law',
              title: 'Set by law',
              rows: [
                { id: 'site', label: 'Site permit', amount: naira(80_000), source: 'Page B882' },
                {
                  id: 'capacity',
                  label: 'Licence to construct, for one unit of capacity',
                  note: 'Multiply by the design capacity.',
                  amount: dollars(1000),
                  source: 'Page B878',
                },
                { id: 'class', label: 'Service permit', amount: naira(27_500, 257_500) },
              ],
              sum: {
                label: 'Subtotal, set by law',
                totals: [naira(107_500, 337_500), dollars(1000)],
                says: 'The class decides which fee applies.',
              },
            },
            {
              id: 'optional',
              title: 'Only if it applies, not added',
              rows: [
                {
                  id: 'burial',
                  label: 'Tank burial authorisation',
                  note: 'Only for a buried tank.',
                  amount: naira(150_000),
                },
                {
                  id: 'distribution',
                  label: 'Distribution licence',
                  amount: naira(0.25),
                  per: 'for each kg',
                },
              ],
            },
            {
              id: 'quotes',
              title: 'To be quoted',
              rows: [
                {
                  id: 'land',
                  label: 'Land',
                  note: 'Ask the owner, and pay a surveyor.',
                  amount: {
                    field: <TextField id="cost-land" name="land" label="Land" hideLabel sign="₦" />,
                  },
                },
                { id: 'power', label: 'Power', amount: 'quote' },
              ],
              sum: {
                label: 'Total',
                totals: [],
                says: 'So far. Not a full cost: 2 of 2 quotes are missing.',
              },
            },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
