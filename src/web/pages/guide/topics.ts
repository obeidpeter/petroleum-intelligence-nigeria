// The order and the groups in which the guide shows its texts, and what belongs beside each of them.
// The texts themselves are records in data/guide/. One that is not named here stands in a last group
// of its guide, so that nothing is lost, and tests/unit/web/pages/guide.test.ts asks for its place.
import { oncePer } from '../../../shared/once.ts';
import type { Decider } from '../../lib/authorities.ts';
import type { RecordOf, Site } from '../../lib/site.ts';

export type GuideName = Exclude<RecordOf<'guide'>['guide'], 'about'>;
export type Topic = RecordOf<'guide'> & { guide: GuideName };

interface Place {
  /** Who decides about this. Left out where the text is about nobody's decision. */
  decides?: readonly Decider[];
  /** The measures of the site that show what the text is about, for the margin. */
  figures?: readonly string[];
}

interface TopicGroup {
  /** The id of its place on the page. */
  id: string;
  title: string;
  /** By the id of the record, in the order in which they are read. */
  topics: Readonly<Record<string, Place>>;
}

interface Guide {
  /** Heads its part of the index. */
  title: string;
  /** One sentence for the reader of its index. */
  intro: string;
  /** Where a topic stands, in the path above its title. `position` is "2 of 7". */
  place: (position: string) => string;
  /** What the browser tab and a search engine say after the title of a topic, if it fits. */
  endings: readonly string[];
  /** What decides in the end. Left out for a guide that explains no law. */
  law?: string;
  groups: readonly TopicGroup[];
}

const upstream = { decides: ['nuprc', 'minister'] } as const;
const downstream = { decides: ['nmdpra'] } as const;
const both = { decides: ['nuprc', 'nmdpra'] } as const;
const round = { decides: ['nuprc', 'minister'] } as const;

export const guides: Readonly<Record<GuideName, Guide>> = {
  'petroleum-industry-act': {
    title: 'The Act, topic by topic',
    intro: 'Each topic explains one subject of the Act and names its sections.',
    place: (position) => `Topic ${position}`,
    endings: [': the Petroleum Industry Act', ': guide'],
    law: 'The Act and the gazette are the law.',
    groups: [
      {
        id: 'who-regulates',
        title: 'The Act and who regulates',
        topics: {
          'pia-overview': both,
          'pia-changes': both,
          'pia-commission': both,
          'pia-authority': both,
          'pia-minister': both,
        },
      },
      {
        id: 'exploring',
        title: 'Exploring and producing',
        topics: {
          'pia-exploration-and-prospecting-licences': upstream,
          'pia-mining-leases': upstream,
          'pia-licence-and-lease-duration': upstream,
          'pia-relinquishment': upstream,
          'pia-conversion': upstream,
          'pia-marginal-fields': upstream,
          'pia-assignment': upstream,
          'pia-penalties': { decides: ['nuprc', 'nmdpra', 'minister'] },
        },
      },
      {
        id: 'licences',
        title: 'Licences for gas and fuel',
        topics: {
          'pia-midstream-downstream-licences': downstream,
          'pia-licence-applications': downstream,
          'pia-third-party-access': downstream,
        },
      },
      {
        id: 'gas',
        title: 'Gas',
        topics: {
          'pia-domestic-gas-delivery': { ...both, figures: ['domestic'] },
          'pia-gas-flaring': { ...both, figures: ['gas-flared', 'gas-flared-share'] },
          'pia-gas-processing-and-transport': downstream,
          'pia-gas-supply-and-distribution': { ...downstream, figures: ['domestic'] },
        },
      },
      {
        id: 'fuel',
        title: 'Fuel',
        topics: {
          'pia-fuel-supply-and-retail': { ...downstream, figures: ['petrol-supply'] },
          'pia-fuel-and-gas-prices': downstream,
          'pia-strategic-stocks': { ...downstream, figures: ['petrol-stock-days'] },
          'pia-consumer-protection': downstream,
        },
      },
      {
        id: 'environment',
        title: 'Environment',
        topics: { 'pia-environment': both, 'pia-decommissioning': both },
      },
      {
        id: 'money',
        title: 'Money',
        topics: {
          'pia-taxes-and-royalties': { decides: ['revenue', 'nuprc'] },
          'pia-gas-infrastructure-fund': downstream,
          'pia-reporting-and-measurement': { decides: ['nuprc'] },
        },
      },
      {
        id: 'communities',
        title: 'Host communities',
        topics: { 'pia-host-community-trusts': both, 'pia-host-community-money': both },
      },
      {
        id: 'companies',
        title: 'Companies and contractors',
        topics: {
          'pia-nnpc-limited': { decides: ['minister'] },
          'pia-service-permits': both,
          'pia-nigerian-content': { decides: ['ncdmb'] },
        },
      },
    ],
  },
  'licensing-round': {
    title: 'The licensing round',
    intro: 'How NUPRC offers blocks, who can bid, and what it costs.',
    place: (position) => `Licensing round, ${position}`,
    endings: [': oil licensing round in Nigeria', ': licensing round'],
    law: 'The guidelines of the round and the Act decide.',
    groups: [
      {
        id: 'taking-part',
        title: 'Taking part',
        topics: {
          'licensing-round-blocks': round,
          'licensing-round-timetable': round,
          'licensing-round-eligibility': round,
          'licensing-round-bids': round,
          'licensing-round-fees': round,
        },
      },
      {
        id: 'round-changes',
        title: 'What can change, and the round before',
        topics: { 'licensing-round-changes': round, 'licensing-round-2025-results': round },
      },
    ],
  },
  methods: {
    title: 'How figures are read',
    intro: 'Where each figure on this site comes from, how it is worked out, and its limits.',
    place: (position) => `How figures are read, ${position}`,
    endings: [': method and limits'],
    groups: [
      {
        id: 'reading-figures',
        title: 'Reading a figure',
        topics: {
          'methods-statuses': {},
          'methods-averages': {},
          'methods-comparison': { figures: ['crude', 'crude-cbn'] },
          'methods-left-out': {},
        },
      },
      {
        id: 'each-figure',
        title: 'Where each figure comes from',
        topics: {
          'methods-oil': { figures: ['combined', 'condensate'] },
          'methods-gas': { figures: ['gas', 'gas-flared'] },
          'methods-crude-price': { figures: ['price-crude'] },
          'methods-fuel-supply': { figures: ['petrol-supply', 'petrol-stock-days'] },
          'methods-rigs': { figures: ['rigs-active'] },
          'methods-licences': {},
          'methods-satellite-flaring': { figures: ['gas-flared'] },
          'methods-oil-spills': {},
        },
      },
      {
        id: 'places-and-costs',
        title: 'Places and costs',
        topics: { 'methods-map': {}, 'methods-business-routes': {} },
      },
    ],
  },
};
export const guideNames = Object.keys(guides) as readonly GuideName[];

const isTopic = (section: RecordOf<'guide'>): section is Topic => section.guide !== 'about';

export interface FilledGroup {
  id: string;
  title: string;
  topics: readonly Topic[];
}

/** The groups of each guide with their records, and those without a place in a group at the end. */
export const groupsOf = oncePer((site: Site): Readonly<Record<GuideName, FilledGroup[]>> => {
  const all = site.guide.filter(isTopic).sort((a, b) => a.order - b.order);
  const fill = (name: GuideName): FilledGroup[] => {
    const { groups } = guides[name];
    const own = all.filter(({ guide }) => guide === name);
    const named = new Set(groups.flatMap(({ topics }) => Object.keys(topics)));
    return [
      ...groups.map(({ id, title, topics }) => ({
        ...{ id, title },
        topics: Object.keys(topics).flatMap((key) => own.find((topic) => topic.id === key) ?? []),
      })),
      { id: `${name}-more`, title: 'More topics', topics: own.filter(({ id }) => !named.has(id)) },
    ].filter(({ topics }) => topics.length > 0);
  };
  return {
    'petroleum-industry-act': fill('petroleum-industry-act'),
    'licensing-round': fill('licensing-round'),
    methods: fill('methods'),
  };
});

/** The topics of a guide in the order in which they are read. */
export const topicsOf = (site: Site, guide: GuideName): readonly Topic[] =>
  groupsOf(site)[guide].flatMap(({ topics }) => topics);

/** What belongs beside a topic. A new one has nothing until it gets its place. */
export const placeOf = ({ guide, id }: Topic): Place =>
  guides[guide].groups.find(({ topics }) => Object.hasOwn(topics, id))?.topics[id] ?? {};
