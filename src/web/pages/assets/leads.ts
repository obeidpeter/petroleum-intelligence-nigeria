// What a record does not say, and where a reader can go from it. Both depend on the kind of the
// facility: who reads about a depot wants something else than who reads about an oil field.
import { formatCount } from '../../../shared/format.ts';
import { gasLayers, mapTargets } from '../../../shared/links.ts';
import type { MissingItem } from '../../components/missing/missing.tsx';
import { linkLabel } from '../../lib/link-label.ts';
import { kindInText, stateInText } from '../../lib/places.ts';
import type { RecordOf, Site } from '../../lib/site.ts';

type Asset = RecordOf<'assets'>;

/** The topics in data/topics/ that readers of a kind ask about most, before the general one. */
const topics: Readonly<Record<string, readonly string[]>> = {
  field: ['field-production', 'licence-holders'],
  refinery: ['refinery-output'],
  depot: ['suppliers', 'fuel-prices'],
};
const general = 'asset-activity';

/** Links to the map and to lists of figures. The page has better ones of its own further down. */
const tooWide = /^(map|explore)(\/|$)/;

export function missingOf(site: Site, { layer }: Asset): MissingItem[] {
  const own = (topics[layer] ?? []).map((id) => toMissing(site.get('topics', id)));
  return [
    ...(layer === 'terminal' ? [byTerminal(site)] : []),
    ...own,
    toMissing(site.get('topics', general)),
  ];
}

const toMissing = ({ label, reason, nearest }: RecordOf<'topics'>): MissingItem => ({
  subject: label,
  reason,
  links: nearest
    .filter(({ to }) => !tooWide.test(to))
    .map(({ label: text, to }) => ({ to, label: text })),
});

/** No topic has this subject, and the guide to what is left out gives the same reason for it. */
const byTerminal = (site: Site): MissingItem => ({
  subject: 'Output through one terminal',
  reason:
    'NUPRC’s monthly table prints it. No permission to republish the rows was found, so the table is linked.',
  links: ['sources/oil', 'guide/methods-left-out'].map((to) => ({
    to,
    label: linkLabel(site, to),
  })),
});

// ---------- Next steps ----------

/** The national figure that is closest to a kind of facility. */
const figures: Readonly<Record<string, string>> = {
  field: 'combined',
  terminal: 'combined',
  processing: 'gas',
  lng: 'gas-exports',
  cng: 'domestic',
  pipeline: 'gas-supply',
  refinery: 'crude-to-refineries',
  depot: 'petrol-supply',
  power: 'gas-to-power',
};

export interface Step {
  to: string;
  query?: Readonly<Record<string, string>>;
  label: string;
  note: string;
}

/**
 * The route that goes with a facility: one that names it, then one that names its kind, and then
 * one for everything around gas. Of several, the one to which it is closest.
 */
export const routeAround = (
  site: Site,
  id: string,
  layer: string,
): RecordOf<'routes'> | undefined =>
  [id, layer, ...(gasLayers.includes(layer) ? ['gas'] : [])]
    .map((target) => {
      const places = (route: RecordOf<'routes'>) => mapTargets(route).indexOf(target);
      const [closest] = site.routes
        .filter((route) => places(route) >= 0)
        .sort((a, b) => places(a) - places(b));
      return closest;
    })
    .find((route) => route !== undefined);

export function stepsFrom(site: Site, { id, layer, states }: Asset): Step[] {
  const figure = figures[layer] ?? 'combined';
  const kind = kindInText(site.get('layers', layer));
  const route = routeAround(site, id, layer);
  return [
    ...states.slice(0, 1).map((state) => {
      const count = site.inState(state).length;
      const place = stateInText(site.get('states', state));
      return {
        to: `states/${state}`,
        label: `See what else is in ${place}`,
        note:
          count > 1
            ? `${count} facilities by kind, the map, and what is not published for a state`
            : 'The map, the neighbours, and what is not published for a state',
      };
    }),
    ...(states.length
      ? []
      : [
          {
            to: 'assets',
            query: { q: 'offshore' },
            label: 'See what else stands at sea',
            note: 'Fields, terminals and plants off the coast, with operator and status',
          },
        ]),
    {
      to: `explore/${figure}`,
      label: 'See the national figure behind it',
      note: `${linkLabel(site, `explore/${figure}`)}, month by month`,
    },
    ...(route
      ? [
          {
            to: `business/${route.id}`,
            label: `Read how to start in business around ${kind}`,
            note: `${route.name}: ${formatCount(route.steps.length, 'step')}, with permits and fees`,
          },
        ]
      : []),
  ];
}
