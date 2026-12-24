// Which dates of the calendar belong to which topic of the guide. The records do not name each
// other, so the documents decide: they belong together when both rely on the same section, or when
// the topic names the whole document as related and hardly any other topic relies on it.
import { oncePer } from '../../shared/once.ts';
import { placesIn } from './law-places.ts';
import type { RecordOf, Site } from './site.ts';

type Event = RecordOf<'calendar'>;
type Topic = RecordOf<'guide'>;

interface TopicDates {
  /** By the id of the topic. */
  events: ReadonlyMap<string, readonly Event[]>;
  /** By the id of the event. */
  topics: ReadonlyMap<string, readonly Topic[]>;
}

/** A summary of the whole Act, which is not where a reader looks for one date. */
const summary = 'pia-overview';

/** A document that more topics rely on is about more than one subject. */
const fewTopics = 2;

/** The places that these cites name, each with its document: "pia-2021 section 47". */
const placesOf = (cites: Event['cites']) =>
  new Set(
    cites.flatMap(({ source, locator = '' }) =>
      placesIn(locator).map((place) => `${source} ${place}`),
    ),
  );

export const topicDates = oncePer((site: Site): TopicDates => {
  const known = site.guide
    .filter(({ id, guide }) => guide !== 'about' && id !== summary)
    .map((topic) => {
      const cites = topic.paragraphs.flatMap((paragraph) => paragraph.cites);
      return {
        topic,
        places: placesOf(cites),
        documents: new Set(cites.map((cite) => cite.source)),
      };
    });
  /** The topics that a document is about. */
  const aboutIt = (source: string) => {
    const users = known.filter(({ documents }) => documents.has(source));
    const isRelated = ({ topic }: (typeof known)[number]) =>
      topic.related?.includes(`sources/${source}`);
    return users.length <= fewTopics ? users.filter(isRelated) : [];
  };
  const topics = new Map<string, Topic[]>();
  const events = new Map<string, Event[]>();
  for (const event of site.calendar) {
    const places = [...placesOf(event.cites)];
    const shared = known.map((item) => places.filter((place) => item.places.has(place)).length);
    // Those with the most places in common: a topic that touches the subject has one of them.
    const best = Math.max(...shared);
    const own =
      best > 0
        ? known.filter((_, index) => shared[index] === best)
        : event.cites.flatMap(({ source }) => aboutIt(source));
    const found = [...new Set(own)].map(({ topic }) => topic);
    topics.set(event.id, found);
    for (const { id } of found) events.set(id, [...(events.get(id) ?? []), event]);
  }
  return { events, topics };
});
