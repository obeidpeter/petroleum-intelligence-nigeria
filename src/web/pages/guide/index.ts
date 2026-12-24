import { hasDate, nextDates } from '../../../shared/calendar.ts';
import { sameFee } from '../../../shared/costs.ts';
import { hasFigure, shownMeasures } from '../../../shared/shown.ts';
import type { DatedItem } from '../../components/dated-list/dated-list.tsx';
import type { Group } from '../../components/grouped-list/grouped-list.tsx';
import { deciders } from '../../lib/authorities.ts';
import { citedSource } from '../../lib/cites.ts';
import { datedItem } from '../../lib/dates.ts';
import { entriesOf } from '../../lib/entries.ts';
import { linkLabel } from '../../lib/link-label.ts';
import { NotFound, Redirect, type PageModule } from '../../lib/page.ts';
import type { Site } from '../../lib/site.ts';
import { linkTerms } from '../../lib/term-links.ts';
import { firstSentence, toDescription, toTitle } from '../../lib/text.ts';
import { topicDates } from '../../lib/topic-dates.ts';
import { GuidePage, type GuideProps } from './guide.tsx';
import { sectionsOfTheAct } from './sections.ts';
import { TopicPage, type FeeTable, type TopicFigure, type TopicProps } from './topic.tsx';
import {
  groupsOf,
  guideNames,
  guides,
  placeOf,
  topicsOf,
  type GuideName,
  type Topic,
} from './topics.ts';

type Props = ({ page: 'index' } & GuideProps) | ({ page: 'topic' } & TopicProps);

const linkTo = ({ id, title }: Topic) => ({ to: `guide/${id}`, label: title });

function loadIndex(site: Site): GuideProps {
  return {
    parts: guideNames.map((name) => ({
      id: name,
      title: guides[name].title,
      intro: guides[name].intro,
      groups: groupsOf(site)[name].map(({ topics, ...group }) => ({
        ...group,
        items: topics.map((topic) => ({ ...linkTo(topic), note: firstSentence(topic.summary) })),
      })),
    })),
    sections: sectionsOfTheAct(site).map(({ sections, topics }) => ({
      numbers: sections.map(String),
      topics: topics.map(linkTo),
    })),
    // The topic with the oldest review decides how old the guide is.
    reviewedOn: guideNames
      .flatMap((name) => topicsOf(site, name).map(({ reviewedOn }) => reviewedOn))
      .reduce((oldest, day) => (day < oldest ? day : oldest)),
  };
}

function loadTopic(site: Site, topic: Topic, today: string): TopicProps {
  const { id, guide, title, summary, paragraphs, reviewedOn, related = [] } = topic;
  const { place, law } = guides[guide];
  const all = topicsOf(site, guide);
  const at = all.indexOf(topic);
  const [before, next] = [all[at - 1], all[at + 1]].map((other) => other && linkTo(other));
  const texts = linkTerms(
    site,
    paragraphs.map(({ text }) => text),
  );
  return {
    ...{ title, summary, law, reviewedOn, today, before },
    place: place(`${at + 1} of ${all.length}`),
    // The page about one of them has no link to itself.
    decides: (placeOf(topic).decides ?? [])
      .map((name) => deciders[name])
      .map(({ label, to }) => (to === `guide/${id}` ? { label } : { label, to })),
    paragraphs: paragraphs.map(({ cites }, index) => ({
      text: texts[index] ?? [],
      sources: cites.map((cite) => citedSource(site, cite)),
    })),
    fees: feesOf(site, topic),
    dates: datesOf(site, topic, today),
    figures: figuresOf(site, topic),
    related: related.map((to) => ({ to, label: linkLabel(site, to) })),
    topics: { count: all.length, groups: briefGroups(site, guide, id) },
    // The last one leads back to the start, so that nobody ends up nowhere.
    next: next ?? { to: 'guide', label: 'All topics of the guide' },
  };
}

const briefGroups = (site: Site, guide: GuideName, current: string): Group[] =>
  groupsOf(site)[guide].map(({ topics, ...group }) => ({
    ...group,
    items: topics.map((topic) => ({ ...linkTo(topic), current: topic.id === current })),
  }));

function feesOf(site: Site, { fees = [] }: Topic): FeeTable[] {
  return [...new Set(fees.map(({ table }) => table))].map((id) => {
    const { title, source, effectiveOn, rows } = site.get('fees', id);
    return {
      ...{ id, title, effectiveOn },
      source: citedSource(site, { source }),
      rows: rows
        .filter((row) => fees.some((fee) => sameFee(fee, { table: id, row: row.id })))
        .map(({ id: row, item, amount, currency, printed, per, note }) => ({
          ...{ id: row, item, amount, currency, printed, per, note },
        })),
    };
  });
}

/** The next time of each event, then those that only a rule sets. One that is over is left out. */
function datesOf(site: Site, { id }: Topic, today: string): DatedItem[] {
  return (topicDates(site).events.get(id) ?? [])
    .flatMap((event) => {
      const [when] = nextDates(event, today);
      if (!when && hasDate(event)) return [];
      return [{ day: when?.lastSafeDay ?? '9', item: datedItem(site, event, when, today) }];
    })
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .map(({ item }) => ({
      ...item,
      // The calendar has the whole text.
      note: undefined,
      links: [{ to: `calendar/${item.id}`, label: 'In the calendar' }],
    }));
}

const figuresOf = (site: Site, topic: Topic): TopicFigure[] =>
  (placeOf(topic).figures ?? []).flatMap((id) => {
    const measure = shownMeasures(site).get(id);
    const newest = measure?.months.filter(hasFigure).at(-1);
    if (!measure || !newest) return [];
    const { name, unit, digits } = measure;
    const { value, period, status, sources } = newest;
    return {
      ...{ id, name, unit, digits, value, period, status },
      sources: sources.map((source) => citedSource(site, { source })),
    };
  });

export default {
  id: 'guide',
  paths: ['/guide', '/guide/:id'],
  nav: { order: 70, place: 'menu' },
  load({ site, params, today }) {
    const { id } = params;
    if (!id) return { page: 'index', ...loadIndex(site) };
    const topic = site.find('guide', id);
    if (!topic) return new NotFound();
    // The texts about this site stand together on a page of their own.
    if (topic.guide === 'about') return new Redirect(`guide/${id}`);
    return { page: 'topic', ...loadTopic(site, topic as Topic, today) };
  },
  head(props) {
    if (props.page === 'topic')
      return {
        title: toTitle(props.title, ': the Petroleum Industry Act', ': guide'),
        description: toDescription(props.summary),
      };
    return {
      title: 'Guide to the Petroleum Industry Act in plain words',
      description:
        'What the Petroleum Industry Act says about licences, gas, fuel, money and communities, topic by topic, with the section of the law beside every paragraph.',
    };
  },
  component: (props) => (props.page === 'topic' ? TopicPage(props) : GuidePage(props)),
  addresses: (site) => [
    '/guide',
    ...guideNames.flatMap((name) => topicsOf(site, name).map(({ id }) => `/guide/${id}`)),
  ],
  search: (site) => entriesOf(site, 'guide'),
} satisfies PageModule<Props>;
