import { toRecordDetails } from '../../../shared/record-details.ts';
import type { Entity, DeepReadonly } from '../../../shared/types.ts';
import type { GalleryEntry } from '../../gallery/entry.ts';
import type { Site } from '../../lib/site.ts';
import { RecordFacts } from './record-facts.tsx';

type Asset = DeepReadonly<Entity.Asset>;

/** The facts of the first record that has what the example is about. */
const draw = (fits: (asset: Asset) => boolean, look: { across?: boolean } = {}) =>
  function facts(site: Site) {
    const record = site.assets.find(fits);
    if (!record) return <p>No record is like this at present.</p>;
    const details = toRecordDetails(record, (id) => site.get('sources', id));
    return <RecordFacts record={record} details={details} {...look} />;
  };

export default {
  title: 'Facts of a record',
  about:
    'What the sources say about one facility. The status has its day, the capacity has what it counts, and the position says how exact it is. Each part can stand alone as well: StatusValue, PositionValue, CapacityValue and EvidenceList.',
  examples: [
    {
      name: 'Beside a map, with a capacity',
      content: (site) => (
        <div class="gallery-narrow">
          {draw(({ capacity, status }) => capacity !== undefined && status !== 'not-stated')(site)}
        </div>
      ),
    },
    {
      name: 'Without a status or an operator',
      content: (site) => (
        <div class="gallery-narrow">
          {draw(({ status, operator }) => status === 'not-stated' && !operator)(site)}
        </div>
      ),
    },
    {
      name: 'While the rest of the record is loading',
      content: (site) => {
        const [record] = site.assets;
        return record && <RecordFacts record={record} />;
      },
    },
    {
      name: 'Across, for a page of its own',
      content: draw(({ precision }) => precision === 'region', { across: true }),
    },
  ],
} satisfies GalleryEntry;
