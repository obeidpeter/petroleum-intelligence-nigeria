// Who comes here: someone who works in a state or writes about it, a trader or a contractor who
// plans there, and a reader whom a search engine sends with "refineries in Rivers State". They ask
// what is there, whether it runs and who runs it, and many of them ask for output or pump prices.
// The first screen therefore counts the facilities by kind and says how many operate, and the map
// follows. Then come all facilities by kind, what stands off the coast, what the site does not have
// for a state with the place where it is, the business routes that fit, and the neighbours. A state
// without a record says at once that this does not mean that there is nothing.
import { formatList } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import { upperFirst } from '../../../shared/words.ts';
import { entriesOf } from '../../lib/entries.ts';
import { NotFound, type PageModule, type PageRequest } from '../../lib/page.ts';
import { kindInText, stateTitle } from '../../lib/places.ts';
import { readQuery } from '../../lib/query.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { shorten, toDescription, toTitle } from '../../lib/text.ts';
import { StatesPage, type ListedState, type ListProps } from './list.tsx';
import { filters, zoneIds, zones } from './parameters.ts';
import { loadState } from './state-data.ts';
import { StatePage, type StateProps } from './state.tsx';
import { describeCounts, facilities, summaryOf } from './summary.ts';

type State = RecordOf<'states'>;
type Props = ({ page: 'list' } & ListProps) | ({ page: 'state' } & StateProps);

const byName = oncePer((site: Site) =>
  [...site.states].sort((a, b) => a.name.localeCompare(b.name, 'en')),
);

function loadList({ site, query, find }: PageRequest): ListProps {
  const { values, notices } = readQuery(query, filters);
  const { q, zone } = values;
  // The site search also finds a state by its capital, and forgives mistakes in the spelling.
  const { entries, readAs } = q.trim() ? find(q, { kind: 'State' }) : {};
  const wanted = entries && new Set(entries.map(({ to }) => to));
  const matching = byName(site).filter(({ id }) => !wanted || wanted.has(`states/${id}`));
  const found = matching.filter((state) => !zone || state.zone === zone);
  const onLand = site.assets.filter(({ states }) => states.length);
  return {
    q,
    zone,
    notices,
    ...(readAs && found.length ? { readAs } : {}),
    groups: zoneIds
      .map((id) => ({
        zone: id,
        states: found.filter((state) => state.zone === id).map((state) => toListed(site, state)),
      }))
      .filter(({ states }) => states.length),
    found: found.length,
    total: site.states.length,
    elsewhere: matching.length - found.length,
    withRecords: site.states.filter(({ id }) => site.inState(id).length).length,
    onLand: onLand.length,
    atSea: site.assets.length - onLand.length,
    shared: onLand.filter(({ states }) => states.length > 1).length,
  };
}

function toListed(site: Site, state: State): ListedState {
  const summary = summaryOf(site, state.id);
  return {
    id: state.id,
    title: stateTitle(state),
    capital: state.capital,
    ...(summary.count
      ? {
          counts: upperFirst(describeCounts(summary)),
          kinds: upperFirst(
            formatList(
              summary.kinds.map(({ layer, records }) => kindInText(layer, records.length)),
            ),
          ),
        }
      : {}),
  };
}

function head(props: Props) {
  if (props.page === 'state') {
    const { title, inText, count, running, parts, capital } = props;
    return {
      title: toTitle(title, ': petroleum facilities, map and sources', ': petroleum facilities'),
      description: toDescription(
        count
          ? `${upperFirst(facilities(count))} on record in ${inText}: ${formatList(parts.map(({ text }) => text))}. ${running || 'None'} reported as operating. With the map, the operators and the sources.`
          : `No petroleum facility is on record in ${inText}, capital ${capital}. What that means, what is on record next door, and which business routes apply.`,
      ),
    };
  }
  const { q, zone, found, total, withRecords } = props;
  const chosen = [q && `“${shorten(q, 30)}”`, zone && zones[zone]].filter(Boolean).join(' in ');
  return {
    title: chosen
      ? toTitle(chosen, ': states of Nigeria', ': states')
      : 'Petroleum facilities by state in Nigeria',
    description: chosen
      ? `${found} of ${total} states of Nigeria, with the petroleum facilities on record in each.`
      : `The petroleum facilities on record in each state of Nigeria, by zone: how many, of which kind and how many operate. ${withRecords} of ${total} have a record.`,
  };
}

export default {
  id: 'states',
  paths: ['/states', '/states/:id'],
  within: 'map',
  load(request) {
    const { site, params } = request;
    if (!params['id']) return { page: 'list', ...loadList(request) };
    const state = site.find('states', params['id']);
    return state ? { page: 'state', ...loadState(site, state) } : new NotFound();
  },
  head,
  component: (props) => (props.page === 'state' ? StatePage(props) : StatesPage(props)),
  addresses: (site) => ['/states', ...site.states.map(({ id }) => `/states/${id}`)],
  examples: () => ['/states?zone=south-south', '/states?q=Ikeja', '/states?q=zzzz&zone=north-east'],
  search: (site) => entriesOf(site, 'states'),
} satisfies PageModule<Props>;
