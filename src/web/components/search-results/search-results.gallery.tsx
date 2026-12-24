import type { GalleryEntry } from '../../gallery/entry.ts';
import { nuprcOil } from '../../gallery/examples.ts';
import { NamedThing, NotCovered, ResultGroup, type NewestFigure } from './search-results.tsx';

const condensate: NewestFigure = {
  value: 194.32,
  unit: 'kb/d',
  digits: 2,
  period: '2026-11',
  status: 'provisional',
};
const agbami = {
  shape: 'circle',
  group: 'production',
  state: 'running',
  approximate: true,
} as const;

export default {
  title: 'Search results',
  about:
    'What the words name comes first, with its answer. The other results follow by kind, each with the reason why it is one.',
  wide: true,
  examples: [
    {
      name: 'A thing that the words name, with its newest figure',
      content: (
        <NamedThing
          id="search-results-figure"
          name="Condensate"
          text="A light liquid hydrocarbon that is a gas in the reservoir and turns liquid at the pressure and temperature of the surface."
          figure={condensate}
          pages={[
            { to: 'explore/condensate', label: 'Every month' },
            { to: 'glossary/condensate', label: 'Glossary' },
          ]}
          sources={[
            { term: 'Figure', sources: [nuprcOil] },
            { term: 'Definition', sources: [{ ...nuprcOil, locator: 'Page 2' }] },
          ]}
        />
      ),
    },
    {
      name: 'A place',
      content: (
        <NamedThing
          id="search-results-place"
          name="Agbami field"
          place={{
            mark: agbami,
            text: 'Oil or gas field, Offshore, in deep water off the Niger Delta. Operating',
          }}
          text="A deepwater field that produces condensate, operated by Star Deep Water Petroleum."
          pages={[
            { to: 'assets/agbami', label: 'The whole record' },
            { to: 'map/agbami', label: 'On the map' },
          ]}
          sources={[]}
        />
      ),
    },
    {
      name: 'A subject that is not on this site',
      content: (
        <NotCovered
          id="search-results-subject"
          subject="Petrol and diesel prices"
          reason="The site holds no retail fuel prices. The publisher does not allow its surveys to be passed on, so they are linked."
          pages={[
            { to: 'glossary/pump-price', label: 'What the pump price covers' },
            { to: 'guide/about-coverage', label: 'What is left out, and why' },
          ]}
        />
      ),
    },
    {
      name: 'Results of one kind: figures',
      content: (
        <ResultGroup
          title="Figures"
          total={2}
          results={[
            {
              name: 'Condensate',
              to: 'explore/condensate',
              figure: { ...condensate, months: 'January 2024 to November 2026' },
            },
            {
              name: 'Crude oil production, Central Bank figures',
              to: 'explore/crude-cbn',
              figure: {
                value: 1.51,
                unit: 'mb/d',
                digits: 2,
                period: '2026-10',
                status: 'reported',
                months: 'January 2021 to October 2026',
              },
              text: [
                { text: 'Crude oil production in million barrels a day, without ', wanted: false },
                { text: 'condensate', wanted: true },
                { text: ', as the Central Bank of Nigeria publishes it.', wanted: false },
              ],
            },
          ]}
        />
      ),
    },
    {
      name: 'Results of one kind: the first of several places',
      content: (
        <ResultGroup
          title="Places"
          total={8}
          all={{ to: 'search', query: { q: 'condensate', kind: 'place' } }}
          results={[
            {
              name: 'Agbami field',
              to: 'assets/agbami',
              mark: agbami,
              about: 'Oil or gas field, Offshore, in deep water off the Niger Delta',
              text: [
                { text: 'A deepwater field that produces ', wanted: false },
                { text: 'condensate', wanted: true },
                { text: '.', wanted: false },
              ],
            },
            {
              name: 'Escravos GTL plant',
              to: 'assets/escravos-gas-to-liquids-plant',
              mark: { shape: 'square', group: 'gas', state: 'running' },
              about: 'Gas processing plant, Escravos, Delta',
            },
          ]}
        />
      ),
    },
    {
      name: 'Results of one kind: more than one page holds',
      content: (
        <ResultGroup
          title="Sources"
          total={640}
          results={[
            {
              name: 'NUPRC oil production table',
              to: 'sources',
              about: 'Nigerian Upstream Petroleum Regulatory Commission, 2026',
            },
            { name: 'NMDPRA monthly factsheets', to: 'sources', about: 'NMDPRA, 2026' },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
