import { queryText } from '../../../shared/links.ts';
import { entriesOf } from '../../lib/entries.ts';
import { NotFound, type PageModule } from '../../lib/page.ts';
import { writeQuery } from '../../lib/query.ts';
import type { Site } from '../../lib/site.ts';
import { toDescription, toTitle } from '../../lib/text.ts';
import { HubPage, type HubProps } from './hub.tsx';
import { loadHub, loadRoute, prepareMaps } from './load.ts';
import { parametersOf } from './parameters.ts';
import type { Route } from './plan.ts';
import { RoutePage, type RouteProps } from './route.tsx';

type Props = ({ page: 'hub' } & HubProps) | ({ page: 'route' } & RouteProps);

export default {
  id: 'business',
  paths: ['/business', '/business/:id'],
  nav: { order: 30, place: 'bar' },
  load(request) {
    const { site, params } = request;
    if (!params['id']) return { page: 'hub', ...loadHub(site) };
    const route = site.find('routes', params['id']);
    return route ? { page: 'route', ...loadRoute(request, route) } : new NotFound();
  },
  head(props) {
    if (props.page === 'route')
      return {
        title: toTitle(
          props.opening.title,
          ' in Nigeria: licences, fees and steps',
          ': licences, fees and steps',
          ': licences and fees',
          ': licences',
        ),
        description: toDescription(
          `${props.opening.sentence} Which licences it takes in Nigeria, who grants them, what the law charges, and the steps in order.`,
        ),
      };
    return {
      title: 'Start a petroleum business in Nigeria: licences and fees',
      description:
        'Which licence each petroleum business takes in Nigeria, who grants it, what the law charges, in which order the steps come, and when to stop.',
    };
  },
  component: (props) => (props.page === 'route' ? RoutePage(props) : HubPage(props)),
  prepare: prepareMaps,
  addresses: (site) => ['/business', ...site.routes.map(({ id }) => `/business/${id}`)],
  examples: (site) => site.routes.flatMap(examplesOf),
  search: (site: Site) => entriesOf(site, 'business'),
} satisfies PageModule<Props>;

/** For each choice of a route, an address with another answer than the one it begins with. */
function examplesOf(route: Route): string[] {
  const parameters = parametersOf(route);
  return (route.choices ?? []).map(({ id, pick, options, start }) => {
    const other = options.filter((option) => !start.includes(option.id)).map((option) => option.id);
    const answer = pick === 'one' ? other.slice(0, 1) : other;
    return `/business/${route.id}${queryText(writeQuery({ [id]: answer }, parameters))}`;
  });
}
