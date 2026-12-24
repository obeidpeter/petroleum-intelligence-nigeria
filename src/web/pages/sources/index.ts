import { entriesOf } from '../../lib/entries.ts';
import { sourceKinds } from '../../lib/labels.ts';
import { NotFound, type PageModule } from '../../lib/page.ts';
import { shorten, toDescription, toTitle } from '../../lib/text.ts';
import { loadList, type ListProps } from './list.ts';
import { loadSource, type SourceProps } from './load-source.ts';
import { SourcePage } from './source.tsx';
import { SourcesPage } from './sources.tsx';

type Props = ({ page: 'list' } & ListProps) | ({ page: 'source' } & SourceProps);

export default {
  id: 'sources',
  paths: ['/sources', '/sources/:id'],
  nav: { order: 90, place: 'menu' },
  load(request) {
    const { site, params } = request;
    if (!params['id']) return { page: 'list', ...loadList(request) };
    const source = loadSource(site, params['id']);
    return source instanceof NotFound ? source : { page: 'source', ...source };
  },
  head(props) {
    if (props.page === 'source')
      return {
        title: toTitle(props.title, ': source, terms and use', ': source and terms', ': source'),
        description: toDescription(
          `${props.shortLabel}, ${props.publisher}: what it supports on this site, what its terms allow and when it was read. ${props.dated}`,
        ),
      };
    const { q, kind, found, total, part } = props;
    const subject = [q && `“${shorten(q, 30)}”`, kind && sourceKinds[kind]]
      .filter(Boolean)
      .join(' in ');
    const page = part > 1 ? `, page ${part}` : '';
    return {
      title: toTitle(subject ? `${subject}: sources` : 'Data and sources of this site', page),
      description: subject
        ? `${found} of the ${total} documents and web pages behind this site, with publisher, kind and terms${page}.`
        : `The ${total} documents and web pages behind the figures and facts on this site, with publisher, kind and terms${page}.`,
    };
  },
  component: (props) => (props.page === 'source' ? SourcePage(props) : SourcesPage(props)),
  addresses: (site) => ['/sources', ...site.sources.map(({ id }) => `/sources/${id}`)],
  examples: () => [
    '/sources?kind=legal',
    '/sources?q=nuprc',
    '/sources?q=fact+sheat&kind=statistics',
    '/sources?part=2',
  ],
  search: (site) => entriesOf(site, 'sources'),
} satisfies PageModule<Props>;
