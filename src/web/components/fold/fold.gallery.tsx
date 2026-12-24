import type { GalleryEntry } from '../../gallery/entry.ts';
import { LinkList } from '../link-list/link-list.tsx';
import { Fold } from './fold.tsx';

export default {
  title: 'Folds and lists of links',
  about: 'A fold is for what many readers do not need. On paper it is open.',
  examples: [
    {
      name: 'Closed, open, only for phones, and closed on phones',
      content: (
        <div class="flow">
          <Fold summary="Cite this chart">
            <p>The citation stands here.</p>
          </Fold>
          <Fold summary="Table, files and citation" open>
            <p>The table stands here.</p>
          </Fold>
          <Fold summary="Shown as value" phoneOnly>
            <p>Wide screens show this without a title to press.</p>
          </Fold>
          <Fold summary="Requirements" phoneClosed>
            <p>This starts closed on a phone and shows everywhere else.</p>
          </Fold>
        </div>
      ),
    },
    {
      name: 'Links',
      content: (
        <LinkList
          links={[
            {
              to: 'business/lpg-distribution',
              label: 'Sell cooking gas (LPG)',
              note: 'federal fees are the same in every state',
            },
            { to: 'guide', label: 'How the Petroleum Industry Act treats gas flaring' },
          ]}
        />
      ),
    },
    {
      name: 'Links in two columns',
      content: (
        <LinkList
          columns={2}
          links={['Abia', 'Akwa Ibom', 'Bayelsa', 'Delta', 'Edo', 'Imo'].map((label) => ({
            label,
            to: `states/${label.toLowerCase().replace(' ', '-')}`,
          }))}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
