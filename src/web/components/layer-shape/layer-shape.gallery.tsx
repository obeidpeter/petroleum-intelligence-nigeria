import type { GalleryEntry } from '../../gallery/entry.ts';
import { RecordEntry, RecordList } from '../record-entry/record-entry.tsx';
import { SiteLink } from '../link/site-link.tsx';
import { Table } from '../table/table.tsx';
import { LayerCounts, LayerShape, MarkSheet, ShapeLegend } from './layer-shape.tsx';
import type { LayerGroup, Shape } from './shapes.ts';

const layers: { id: string; count: number; name: string; shape: Shape; group: LayerGroup }[] = [
  { id: 'field', count: 38, name: 'Oil and gas fields', shape: 'circle', group: 'production' },
  {
    id: 'terminal',
    count: 29,
    name: 'Terminals and floating units',
    shape: 'triangle',
    group: 'production',
  },
  { id: 'processing', count: 18, name: 'Gas processing plants', shape: 'square', group: 'gas' },
  { id: 'lng', count: 6, name: 'LNG plants', shape: 'pentagon', group: 'gas' },
  { id: 'cng', count: 3, name: 'CNG facilities', shape: 'cross', group: 'gas' },
  { id: 'pipeline', count: 9, name: 'Pipelines', shape: 'diamond', group: 'pipelines' },
  { id: 'refinery', count: 12, name: 'Refineries', shape: 'hexagon', group: 'fuels' },
  { id: 'depot', count: 19, name: 'Fuel and LPG depots', shape: 'triangle-down', group: 'fuels' },
  { id: 'power', count: 28, name: 'Gas power stations', shape: 'star', group: 'power' },
];

export default {
  title: 'Marks of the map',
  about:
    'The shape says which layer, the colour which group. Filled is operating, open is not, and a dot means that the sources do not say. A broken ring stands for an area.',
  examples: [
    {
      name: 'Every shape in every form',
      content: (
        <Table
          caption="The nine shapes in their forms"
          rowId={({ id }) => id}
          rows={layers}
          columns={[
            { head: 'Layer', cell: ({ name }) => name },
            {
              head: 'Operating',
              cell: (layer) => <LayerShape {...layer}>filled</LayerShape>,
            },
            {
              head: 'Not operating',
              cell: (layer) => (
                <LayerShape {...layer} state="stopped">
                  open
                </LayerShape>
              ),
            },
            {
              head: 'Not stated',
              cell: (layer) => (
                <LayerShape {...layer} state="unknown">
                  dot
                </LayerShape>
              ),
            },
            {
              head: 'An area',
              cell: (layer) => (
                <LayerShape {...layer} approximate>
                  ring
                </LayerShape>
              ),
            },
          ]}
        />
      ),
    },
    {
      name: 'The legend',
      content: (
        <div class="gallery-narrow">
          <ShapeLegend
            counts={{ running: 95, stopped: 23, unknown: 44, approximate: 40, lines: 9 }}
          />
        </div>
      ),
    },
    {
      name: 'Layers with their counts',
      content: (
        <div class="gallery-narrow">
          <LayerCounts
            layers={layers.map(({ id, name, ...look }) => ({
              ...look,
              id,
              name: (
                <SiteLink class="plain" to="map" query={{ layers: id }}>
                  {name}
                </SiteLink>
              ),
            }))}
          />
        </div>
      ),
    },
    {
      name: 'Records in a list',
      content: (
        <div class="gallery-narrow">
          <RecordList label="Facilities">
            <RecordEntry
              name="Bonny Oil Terminal"
              to="map/bonny-oil-terminal"
              layer={{
                shape: 'triangle',
                group: 'production',
                singular: 'Terminal or floating unit',
              }}
              status="operating"
              detail="Rivers"
            />
            <RecordEntry
              name="Port Harcourt Refining Company"
              to="map/port-harcourt"
              layer={{ shape: 'hexagon', group: 'fuels', singular: 'Refinery' }}
              status="rehabilitation"
              detail="Rivers"
              current
            />
            <RecordEntry
              name="Butane Energy LPG plant, Katsina"
              to="map/butane-energy-lpg-plant-katsina"
              layer={{ shape: 'triangle-down', group: 'fuels', singular: 'Fuel or LPG depot' }}
              status="not-stated"
              approximate
            />
          </RecordList>
        </div>
      ),
    },
    {
      name: 'A long list, whose marks are drawn once',
      content: (
        <div class="gallery-narrow">
          <MarkSheet
            id="gallery-marks"
            marks={layers.map(({ shape, group }) => ({ shape, group, state: 'running' }))}
          />
          <RecordList label="Facilities, drawn from a sheet">
            {layers.map(({ id, name, shape, group }) => (
              <RecordEntry
                name={name}
                to={`map/${id}`}
                layer={{ shape, group, singular: name }}
                status="operating"
                sheet="gallery-marks"
                key={id}
              />
            ))}
          </RecordList>
        </div>
      ),
    },
  ],
} satisfies GalleryEntry;
