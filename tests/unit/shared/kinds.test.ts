import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allKinds,
  linkTo,
  namedKinds,
  recordsOf,
  withoutNames,
} from '../../../src/shared/kinds.ts';
import { linkAddress } from '../../../src/shared/links.ts';
import { largeData } from '../../fixtures/assistant.ts';

test('every list of records has an entry, or is known to have no names', () => {
  const lists = Object.entries(largeData)
    .filter(([, value]) => Array.isArray(value))
    .map(([name]) => name);
  assert.ok(lists.length >= 13);
  const named = allKinds.map(([, { from }]) => from as string);
  for (const list of lists)
    assert.ok(
      named.includes(list) !== withoutNames.includes(list),
      `${list}: add it to namedKinds or to withoutNames in src/shared/kinds.ts`,
    );
  assert.equal(new Set(named).size, named.length);
});

test('every record has a name, and a link that has an address', () => {
  for (const [kind, { page }] of allKinds) {
    const records = recordsOf(largeData, kind);
    assert.ok(records.length, `tests/fixtures/large.ts has no record of the kind "${kind}"`);
    for (const { id, names } of records) assert.ok(names[0]?.trim(), `${kind} ${id}`);
    const link = linkTo(kind, records[0]?.id ?? '');
    assert.equal(link === undefined, page === undefined);
    if (link) assert.match(linkAddress(link), /^\//);
  }
  assert.equal(linkTo('term', 'royalty'), 'glossary/royalty');
  assert.equal(linkTo('event', 'filing-day'), 'calendar/filing-day');
  assert.equal(linkTo('topic', 'prices'), undefined);
  assert.equal(namedKinds.asset.isCommon, false);
});

test('layers, guide sections and events can have other names, like the records with their own', () => {
  const aliases = ['what people say'];
  const { layers, guide, calendar } = largeData;
  const data = {
    ...largeData,
    layers: layers.map((layer) => ({ ...layer, aliases })),
    guide: guide.map((section) => ({ ...section, aliases })),
    calendar: calendar.map((event) => ({ ...event, aliases })),
  };
  for (const kind of ['layer', 'guide', 'event'] as const) {
    assert.deepEqual(recordsOf(data, kind)[0]?.aliases, aliases, kind);
    assert.deepEqual(recordsOf(largeData, kind)[0]?.aliases, [], kind);
  }
});
