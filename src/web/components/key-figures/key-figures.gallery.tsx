import type { GalleryEntry } from '../../gallery/entry.ts';
import {
  factsheet,
  nuprcGas,
  nuprcOil,
  nuprcRigs,
  oil,
  petrolStock,
  petrolSupply,
  rigs,
} from '../../gallery/examples.ts';
import { LineLegend } from '../line-key/line-key.tsx';
import { SourceLink } from '../source/source.tsx';
import { KeyFigures } from './key-figures.tsx';

export default {
  title: 'Key figures',
  about:
    'The trend lines share one calendar and each has its own scale. On phones the lines go and both changes stay.',
  wide: true,
  examples: [
    {
      name: 'With a gap in a line, a short series, a long unit and one without figures',
      content: (
        <div class="flow">
          <KeyFigures
            caption="Newest national figures"
            from="2024-01"
            to="2026-12"
            figures={[
              {
                id: 'combined',
                name: 'Oil and condensate',
                note: 'crude plus condensate',
                link: { to: 'explore', query: { s: 'combined' } },
                unit: 'kb/d',
                digits: 2,
                line: 1,
                months: oil,
                source: <SourceLink {...nuprcOil} />,
              },
              {
                id: 'rigs-active',
                name: 'Active rigs',
                note: 'counted in the month',
                link: { to: 'explore' },
                unit: 'rigs',
                digits: 0,
                line: 5,
                months: rigs,
                source: <SourceLink {...nuprcRigs} />,
              },
              {
                id: 'petrol-stock-days',
                name: 'Petrol stock',
                note: 'days it would last',
                link: { to: 'explore' },
                unit: 'days',
                digits: 1,
                line: 4,
                months: petrolStock,
                source: <SourceLink {...factsheet} />,
              },
              {
                id: 'petrol-supply',
                name: 'Petrol supply',
                note: 'a unit that takes two lines',
                link: { to: 'explore' },
                unit: 'million litres a day',
                digits: 1,
                line: 1,
                months: petrolSupply,
                source: <SourceLink {...factsheet} />,
              },
              {
                id: 'gas',
                name: 'Gas produced',
                link: { to: 'explore', query: { s: 'gas' } },
                unit: 'Bscf/d',
                digits: 3,
                line: 3,
                months: [],
                source: <SourceLink {...nuprcGas} />,
              },
            ]}
          />
          <LineLegend />
        </div>
      ),
    },
  ],
} satisfies GalleryEntry;
