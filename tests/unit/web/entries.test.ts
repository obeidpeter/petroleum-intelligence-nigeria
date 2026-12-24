import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { linkAddress, pageNames } from '../../../src/shared/links.ts';
import { entriesOf } from '../../../src/web/lib/entries.ts';
import { everydayMeanings, everydayWords } from '../../../src/web/lib/everyday-words.ts';
import { simplify } from '../../../src/web/lib/words.ts';
import { resultKinds } from '../../../src/web/lib/result-kinds.ts';
import { makeSite } from '../../../src/web/lib/site.ts';

const data = siteData(await loadData(join(root, 'data')));
const site = makeSite(data);
const byPage = new Map(pageNames.map((page) => [page, entriesOf(site, page)]));
const all = [...byPage.values()].flat();
const names = (page: (typeof pageNames)[number]) => byPage.get(page)?.map(({ name }) => name) ?? [];

test('every page is found itself, once, with words of its own', () => {
  for (const [page, [own]] of byPage) {
    assert.equal(own?.kind, 'Page', page);
    assert.equal(own.to, page);
    assert.ok(own.aliases.length && own.text, page);
  }
  assert.equal(all.filter(({ kind }) => kind === 'Page').length, pageNames.length);
});

test('every record of the site is found, on the page that shows it', () => {
  const has = (page: (typeof pageNames)[number], records: readonly { name: string }[]) => {
    assert.ok(records.length, page);
    for (const { name } of records) assert.ok(names(page).includes(name), `${page}: ${name}`);
  };
  const titled = (records: readonly { title: string }[]) =>
    records.map(({ title }) => ({ name: title }));
  has(
    'explore',
    data.series.map(({ shortName }) => ({ name: shortName })),
  );
  has(
    'map',
    data.layers.map(({ label }) => ({ name: label })),
  );
  has('assets', data.assets);
  has('business', data.routes);
  has('fees', titled(data.fees));
  has(
    'fees',
    data.fees.flatMap(({ rows }) => rows.map(({ item }) => ({ name: item }))),
  );
  has('guide', titled(data.guide.filter(({ guide }) => guide !== 'about')));
  has('about', titled(data.guide.filter(({ guide }) => guide === 'about')));
  has('licensing', data.blocks);
  has('calendar', titled(data.calendar));
  has(
    'glossary',
    data.glossary.map(({ term }) => ({ name: term })),
  );
  has('catalogue', titled(data.tables));
  has('sources', titled(data.sources));
  assert.equal(names('states').length, data.states.length + 1);
});

test('every kind of result has a name, a text and an address', () => {
  assert.deepEqual(new Set(all.map(({ kind }) => kind)), new Set(Object.keys(resultKinds)));
  for (const { kind, name, text, to, query } of all) {
    assert.ok(name.trim() && text.trim(), `${kind} "${name}"`);
    assert.match(linkAddress(to, query), /^\/(?!\/)/);
  }
});

test('everyday words belong to records that exist', () => {
  for (const [to, words] of Object.entries(everydayWords)) {
    const entries = all.filter((entry) => entry.to === to);
    assert.ok(entries.length, `nothing leads to ${to}`);
    for (const { everyday } of entries) assert.equal(everyday?.words, words);
  }
});

test('a word whose everyday meaning is explained leads to a record', () => {
  const words = new Set(Object.values(everydayWords).flat().map(simplify));
  for (const [word, meaning] of Object.entries(everydayMeanings)) {
    assert.ok(words.has(word), word);
    assert.match(meaning, /\.$/);
  }
});

test('a subject that the site does not have leads to the page that says so', () => {
  const subjects = byPage.get('search')?.filter(({ kind }) => kind === 'Not on this site') ?? [];
  assert.ok(subjects.length);
  for (const { name, to, query, text } of subjects) {
    assert.equal(linkAddress(to, query), linkAddress('search', { q: name }));
    assert.equal(text, data.topics.find(({ label }) => label === name)?.reason);
  }
});
