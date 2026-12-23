import assert from 'node:assert/strict';
import test from 'node:test';
import type { EntityKind } from '../../../../src/assistant/contract.ts';
import { namedRecords } from '../../../../src/assistant/intents/named.ts';
import { contextFor, readAndTag } from '../../../../src/assistant/pipeline.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import { largeData, today } from '../../../fixtures/assistant.ts';

const [asset] = largeData.assets as [Entity.Asset];
const [route] = largeData.routes as [Entity.Route];
const [event] = largeData.calendar as [Entity.Event];
const [term] = largeData.glossary as [Entity.Term];
const [source] = largeData.sources as [Entity.Source];

// Records of several kinds with one name: a map record, a route and a term called "Zubar hub", and
// so on. "Zubar Agency" and "Zubar Trust" are bodies because their terms are institutions, and only
// the agency has published a source.
const context = contextFor(
  {
    ...largeData,
    assets: [{ ...asset, id: 'hub', name: 'Zubar hub', aliases: [] }],
    routes: [
      { ...route, id: 'hub', name: 'Zubar hub', aliases: [] },
      { ...route, id: 'station', name: 'Zubar station', aliases: [] },
    ],
    calendar: [{ ...event, id: 'station-day', title: 'Zubar station' }],
    glossary: [
      { ...term, id: 'hub', term: 'Zubar hub', aliases: [] },
      { ...term, id: 'station', term: 'Zubar station', aliases: [] },
      { ...term, id: 'agency', term: 'Zubar Agency', aliases: [], category: 'institutions' },
      { ...term, id: 'trust', term: 'Zubar Trust', aliases: [], category: 'institutions' },
    ],
    sources: [
      ...largeData.sources,
      { ...source, id: 'agency-report', publisherId: 'agency', publisher: 'Zubar Agency' },
    ],
  },
  today,
);
const kindsIn = (text: string): EntityKind[] =>
  namedRecords(readAndTag(text, context), context).map(({ value }) => value.kind);

test('a name goes to the kind of record that fits what is asked', () => {
  const cases: [string, EntityKind][] = [
    ['Where is Zubar hub?', 'asset'],
    ['Tell me about Zubar hub', 'asset'],
    ['What does Zubar hub mean?', 'term'],
    ['What is a Zubar hub?', 'term'],
    ['What is the Zubar hub capacity?', 'asset'],
    ['How do I start a Zubar station?', 'route'],
    ['What is a Zubar station?', 'term'],
    ['What licence does a Zubar station need?', 'route'],
    ['When is Zubar station?', 'event'],
    ['Who runs Zubar Agency?', 'body'],
    ['What does Zubar Agency do?', 'body'],
    ['What does Zubar Agency stand for?', 'term'],
    ['What is Zubar Agency?', 'term'],
    ['What does Zubar Trust do?', 'term'],
  ];
  for (const [text, kind] of cases) assert.deepEqual(kindsIn(text), [kind], text);
});

test('each name is given once, in the order of the question', () => {
  assert.deepEqual(kindsIn('Compare Zubar Agency with Zubar hub'), ['body', 'asset']);
  assert.deepEqual(kindsIn('oil production in June'), []);
});
