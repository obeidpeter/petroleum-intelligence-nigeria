import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { placesIn } from '../../../src/web/lib/law-places.ts';
import { makeSite, type RecordOf } from '../../../src/web/lib/site.ts';
import { topicDates } from '../../../src/web/lib/topic-dates.ts';

const site = makeSite(siteData(await loadData(join(root, 'data'))));
const { events, topics } = topicDates(site);

type Cites = RecordOf<'calendar'>['cites'];
const placesOf = (cites: Cites) =>
  cites.flatMap(({ source, locator = '' }) => placesIn(locator).map((at) => `${source} ${at}`));
const citesOf = (topic: RecordOf<'guide'>) => topic.paragraphs.flatMap(({ cites }) => cites);

test('a date and a topic rely on the same section, or on a document that the topic is about', () => {
  let count = 0;
  for (const event of site.calendar)
    for (const topic of topics.get(event.id) ?? []) {
      const own = new Set(placesOf(citesOf(topic)));
      assert.ok(
        placesOf(event.cites).some((place) => own.has(place)) ||
          event.cites.some(({ source }) => topic.related?.includes(`sources/${source}`)),
        `${event.id} and ${topic.id}`,
      );
      count += 1;
    }
  assert.ok(count > site.calendar.length / 2, 'most dates have their rule in the guide');
});

test('the way from a date to its topic and the way back are the same', () => {
  const there = site.calendar.flatMap(({ id }) =>
    (topics.get(id) ?? []).map((topic) => `${topic.id} ${id}`),
  );
  const back = [...events].flatMap(([topic, own]) => own.map(({ id }) => `${topic} ${id}`));
  assert.deepEqual(back.sort(), there.sort());
  assert.equal(new Set(there).size, there.length);
});

test('the pages about this site have no dates of the law', () => {
  for (const { id, guide } of site.guide) if (guide === 'about') assert.ok(!events.has(id), id);
});
