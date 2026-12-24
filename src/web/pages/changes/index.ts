import { parseSiteLink } from '../../../shared/links.ts';
import { entriesOf } from '../../lib/entries.ts';
import { pageLabels } from '../../lib/labels.ts';
import { linkLabel } from '../../lib/link-label.ts';
import type { PageModule } from '../../lib/page.ts';
import { ChangesPage, type ChangesProps } from './changes.tsx';

/** "Guide", for the link "guide/methods-gas". */
function pageOf(link: string): string {
  const page = parseSiteLink(link)?.page;
  return page ? pageLabels[page].short : '';
}

/** Years of changes. The feed has all of them. */
const most = 60;
const mostCorrections = 3;

export default {
  id: 'changes',
  paths: ['/changes'],
  load({ site }) {
    // The records come with the newest change first.
    const shown = site.changes.slice(0, most);
    const days = [...new Set(shown.map(({ date }) => date))];
    return {
      days: days.map((date) => ({
        date,
        changes: shown
          .filter((change) => change.date === date)
          .map(({ id, title, kind, text, links = [] }) => ({
            ...{ id, title, kind, text },
            links: links.map((to) => ({ to, label: linkLabel(site, to), page: pageOf(to) })),
          })),
      })),
      corrections: shown
        .filter(({ kind }) => kind === 'correction')
        .slice(0, mostCorrections)
        .map(({ id, title }) => ({ id, title })),
      ...(days[0] ? { newest: days[0] } : {}),
      shown: shown.length,
      total: site.changes.length,
    };
  },
  head: () => ({
    title: 'What changed on this site',
    description:
      'New figures, corrections and new content by date, each with links to the pages that changed, and a feed to follow them.',
  }),
  component: ChangesPage,
  addresses: () => ['/changes'],
  search: (site) => entriesOf(site, 'changes'),
} satisfies PageModule<ChangesProps>;
