import assert from 'node:assert/strict';
import test from 'node:test';
import type { SearchEntry } from '../../../src/web/lib/page.ts';
import { makeSearch } from '../../../src/web/lib/search.ts';

const entry = (name: string, aliases: string[] = [], text = 'Nothing more.'): SearchEntry => ({
  kind: 'Test',
  name,
  aliases,
  to: 'home',
  text,
});
const search = makeSearch([
  entry('Bonny Light price', ['crude oil price'], 'The price of a barrel.'),
  entry('Bonny', [], 'A terminal at the coast.'),
  entry('Bonny LNG plant', ['Nigeria LNG', 'NLNG']),
  entry('Port Harcourt refinery'),
  entry('Depot licence', ['storage permit'], 'Needed for a tank near Bonny.'),
  entry('Condensate', ['natural gasoline']),
  entry('Gas flaring', ['flared gas'], 'Burning gas at a field.'),
  entry('Òkìtìpupa', [], 'A town in Ondo.'),
  entry('Non-associated gas'),
  entry('PMS', ['petrol', 'premium motor spirit']),
  entry('Rice'),
  entry('Licences'),
]);
const names = (words: string, most?: number) =>
  search(words, { most }).entries.map(({ name }) => name);

test('the same name comes first, then the start, an alias, a word and the text', () => {
  assert.deepEqual(names('bonny'), [
    'Bonny',
    'Bonny LNG plant',
    'Bonny Light price',
    'Depot licence',
  ]);
  assert.equal(names('nlng')[0], 'Bonny LNG plant');
  assert.equal(names('petrol')[0], 'PMS');
  assert.equal(names('harcourt')[0], 'Port Harcourt refinery');
  assert.deepEqual(names('coast'), ['Bonny']);
  assert.deepEqual(names('bonny', 2), ['Bonny', 'Bonny LNG plant']);
});

test('capitals, accents, hyphens, spaces and plurals do not matter', () => {
  for (const words of ['PORT HARCOURT', 'port-harcourt', 'portharcourt', '  Port   Harcourt '])
    assert.equal(names(words)[0], 'Port Harcourt refinery', words);
  assert.equal(names('okitipupa')[0], 'Òkìtìpupa');
  assert.equal(names('Òkìtìpupa')[0], 'Òkìtìpupa');
  assert.equal(names('nonassociated')[0], 'Non-associated gas');
  assert.equal(names('refineries')[0], 'Port Harcourt refinery');
  assert.equal(names('licence')[0], 'Licences');
});

test('a small spelling mistake is corrected, and the reader is told', () => {
  for (const [words, name, readAs] of [
    ['condensat', 'Condensate', undefined],
    ['condesate', 'Condensate', 'condensate'],
    ['harcuort', 'Port Harcourt refinery', 'harcourt'],
    ['refinary', 'Port Harcourt refinery', 'refinery'],
    ['bony', 'Bonny', 'bonny'],
  ] as const) {
    const { entries, readAs: read } = search(words);
    assert.equal(entries[0]?.name, name, words);
    assert.equal(read, readAs, words);
  }
  // Too short, or too far away, to guess.
  for (const words of ['xyz', 'pmx', 'helicopter', 'dice', '2025'])
    assert.deepEqual(search(words), { entries: [] }, words);
});

test('a whole question finds the entries that fit it', () => {
  assert.equal(names('what is condensate')[0], 'Condensate');
  assert.equal(names('where is the port harcourt refinery')[0], 'Port Harcourt refinery');
  assert.equal(names('do I need a licence for a depot?')[0], 'Depot licence');
});

test('nothing is found for no words, and signs are no words', () => {
  for (const words of ['', '   ', '?!', '<script>', '.*'])
    assert.ok(search(words).entries.length === 0, words);
});

test('the words of one kind of entries are corrected with their own words alone', () => {
  const entries = [
    { ...entry('Lease'), kind: 'Term' },
    { ...entry('Lekki terminal', [], 'A lesse of the port.'), kind: 'Facility' },
  ];
  const find = makeSearch(entries);
  // Another kind has the misspelt word, so a search of everything leaves it as it is.
  assert.deepEqual(find('lesse').readAs, undefined);
  assert.deepEqual(find('lesse', { kind: 'Term' }), { entries: [entries[0]], readAs: 'lease' });
  assert.deepEqual(find('lease', { kind: 'Permit' }), { entries: [] });
});

test('a very long text is cut and answered quickly', () => {
  const start = process.cpuUsage();
  search('condesate '.repeat(100_000));
  search('x'.repeat(1_000_000));
  search('💡'.repeat(500_000));
  const { user, system } = process.cpuUsage(start);
  assert.ok(user + system < 1_000_000, `${user + system} microseconds`);
});
