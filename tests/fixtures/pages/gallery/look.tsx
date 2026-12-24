import type { GalleryEntry } from '../../../../src/web/gallery/entry.ts';

const colours: Record<string, string> = {
  paper: 'the page',
  wash: 'under the pointer, pressed',
  rule: 'thin lines',
  edge: 'edges of controls',
  'ink-2': 'second text',
  ink: 'text and actions',
  here: 'chosen or current',
  'here-wash': 'a chosen row',
  production: 'map: fields, terminals',
  gas: 'map: gas plants, LNG, CNG',
  pipelines: 'map: pipelines',
  fuels: 'map: refineries, depots',
  power: 'map: power stations',
  'line-1': 'chart line 1',
  'line-2': 'chart line 2',
  'line-3': 'chart line 3',
  'line-4': 'chart line 4',
  'line-5': 'chart line 5',
  'line-6': 'chart line 6',
};

export const look = {
  title: 'Colour and type',
  about:
    'The colours of the map name groups of facilities. The lines of a chart have numbers, and lines.ts gives each measure its own.',
  examples: [
    {
      name: 'Colours',
      content: (
        <ul class="gallery-swatches" role="list">
          {Object.entries(colours).map(([token, use]) => (
            <li key={token}>
              <svg aria-hidden="true">
                <rect
                  x="0.5"
                  y="0.5"
                  width="99%"
                  height="38"
                  fill={`var(--${token})`}
                  stroke="var(--edge)"
                />
              </svg>
              <b>{token}</b>
              <small class="quiet">{use}</small>
            </li>
          ))}
        </ul>
      ),
    },
    {
      name: 'Type',
      content: (
        <>
          <p class="gallery-lead">Title of the start page, 36 px</p>
          <p class="gallery-h1">Page title, 28 px</p>
          <p class="gallery-figure">Figure or answer, 22 px</p>
          <p class="gallery-h2">Section title, 19 px</p>
          <p class="lede">First paragraph and guide text, 17 px</p>
          <p>Text and tables, 15 px, with figures of one width: 1,716.74</p>
          <p class="note">Notes and margin, 13 px</p>
          <p class="gallery-axis">Axes and map, 12 px, the smallest</p>
        </>
      ),
    },
  ],
} satisfies GalleryEntry;
