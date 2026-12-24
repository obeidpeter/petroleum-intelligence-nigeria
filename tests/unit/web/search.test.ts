import assert from 'node:assert/strict';
import test from 'node:test';
import type { SearchEntry } from '../../../src/web/lib/page.ts';
import { makeSearch } from '../../../src/web/lib/search.ts';

const entry = (
  name: string,
  aliases: string[] = [],
  text = 'Nothing more.',
  kind: SearchEntry['kind'] = 'Term',
): SearchEntry => ({
  kind,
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
    assert.deepEqual([search(words).entries, search(words).readAs], [[], undefined], words);
});

test('a name of several words is corrected as a whole', () => {
  // "Filing" is a word of this site too.
  const { entries, readAs } = makeSearch([
    entry('Filling station'),
    entry('Filing dates', [], 'Dates of returns. A pumping station is no part of it.'),
  ])('filing station');
  assert.equal(entries[0]?.name, 'Filling station');
  assert.equal(readAs, 'filling station');
});

test('it is known how many results have the name that was typed', () => {
  assert.equal(search('bonny').named, 1);
  assert.equal(search('Licence').named, 1);
  assert.equal(search('what is petrol').named, 1);
  assert.equal(search('petrol').named, 1);
  assert.equal(search('harcourt').named, 0);
  // The reader is still typing, or has typed more than the name.
  assert.equal(search('condensat').named, 0);
  assert.equal(search('where is bonny on the coast').named, 0);
});

test('documents come last unless they are named, and an amount is never named', () => {
  const find = makeSearch([
    entry('Gas report 2025', [], 'Of the regulator', 'Source'),
    entry('Gas lift'),
    entry('Licence to operate', [], '₦1,000,000. Depots', 'Fee'),
    entry('Licence to operate', [], '₦2,000,000. Stations', 'Fee'),
  ]);
  assert.deepEqual(
    find('gas').entries.map(({ kind }) => kind),
    ['Term', 'Source'],
  );
  assert.equal(find('gas report 2025').named, 1);
  assert.equal(find('licence to operate').entries.length, 2);
  assert.equal(find('licence to operate').named, 0);
});

test('a subject that the site does not have comes after what it has', () => {
  const missing = 'Not on this site';
  const find = makeSearch([
    entry('Work in the industry', ['offshore jobs', 'NEPA'], 'No jobs offshore.', missing),
    entry('Power prices', ['electricity tariff'], 'No prices.', missing),
    entry('Pipelines', [], 'Some of them lie offshore.'),
    entry('Offshore'),
    entry('Regulated electricity prices', ['electricity tariff']),
  ]);
  const found = (words: string) => find(words).entries.map(({ name }) => name);
  assert.deepEqual(found('electricity tariff'), ['Regulated electricity prices', 'Power prices']);
  // One word of "offshore jobs" does not mean the subject, unless nothing else has the word.
  assert.deepEqual(found('offshore'), ['Offshore', 'Pipelines']);
  assert.deepEqual(found('jobs'), ['Work in the industry']);
  assert.equal(found('offshore jobs')[0], 'Work in the industry');
  assert.equal(find('offshore jobs').named, 1);
  assert.equal(find('nepa').named, 1);
});

test('a single letter finds the names that begin with it', () => {
  assert.deepEqual(names('r'), ['Rice']);
  assert.deepEqual(names('b'), ['Bonny', 'Bonny LNG plant', 'Bonny Light price']);
  assert.deepEqual(names('z'), []);
});

test('without a result for all words, the ones with the rare words come', () => {
  const { entries, partly, named } = search('bonny helicopter');
  assert.equal(entries[0]?.name, 'Bonny');
  assert.equal(partly, true);
  assert.equal(named, 0);
  assert.equal(search('bonny').partly, false);
  assert.deepEqual(search('helicopter helicopters'), {
    entries: [],
    named: 0,
    partly: false,
    words: ['helicopter'],
  });
});

test('names that look like the words are offered when nothing is found', () => {
  assert.deepEqual(names('condansayt'), []);
  assert.equal(search.similar('condansayt', 3)[0], 'Condensate');
  assert.equal(search.similar('port hacort refinry', 1).length, 1);
  assert.deepEqual(search.similar('xyz', 3), []);
  assert.deepEqual(search.similar('', 3), []);
});

test('a name is offered as its entry writes it, not in the plural of another entry', () => {
  const share = entry('Condensate', ['condensate share'], 'A figure.', 'Figure');
  const term = entry('Gas liquids', ['condensates'], 'A word.');
  for (const entries of [
    [share, term],
    [term, share],
  ])
    assert.equal(makeSearch(entries).similar('condansayt', 3)[0], 'Condensate');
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
  const entries = [entry('Lease'), entry('Lekki terminal', [], 'A lesse of the port.', 'Place')];
  const find = makeSearch(entries);
  // Another kind has the misspelt word, so a search of everything leaves it as it is.
  assert.deepEqual(find('lesse').readAs, undefined);
  const terms = find('lesse', { kind: 'Term' });
  assert.deepEqual([terms.entries, terms.readAs], [[entries[0]], 'lease']);
  assert.deepEqual(find('lease', { kind: 'Fee' }).entries, []);
});

test('a very long text is cut and answered quickly', () => {
  const start = process.cpuUsage();
  search('condesate '.repeat(100_000));
  search('x'.repeat(1_000_000));
  search('💡'.repeat(500_000));
  const { user, system } = process.cpuUsage(start);
  assert.ok(user + system < 1_000_000, `${user + system} microseconds`);
});
