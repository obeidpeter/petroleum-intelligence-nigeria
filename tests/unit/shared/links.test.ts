import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  gasLayers,
  linkAddress,
  mapLayers,
  parseSiteLink,
  queryText,
} from '../../../src/shared/links.ts';

test('a link names a page, or a page and a record', () => {
  assert.deepEqual(parseSiteLink('calendar'), { page: 'calendar' });
  assert.deepEqual(parseSiteLink('map/bonny'), { page: 'map', id: 'bonny' });
  for (const link of [
    '',
    'nowhere',
    'constructor',
    '#map',
    'map/',
    'map/Bonny',
    'map/bonny/more',
    'about/method',
    'https://site.example/map',
  ])
    assert.equal(parseSiteLink(link), undefined, link);
});

test('every kind of link has an address', () => {
  const addresses = {
    home: '/',
    explore: '/explore',
    'explore/crude': '/explore?s=crude',
    map: '/map',
    'map/bonny': '/map?asset=bonny',
    'map/pipeline': '/map?layers=pipeline',
    'map/gas': '/map?layers=processing,lng,cng',
    'map/all': '/map',
    assets: '/map?view=list',
    'assets/bonny': '/assets/bonny',
    states: '/states',
    'states/rivers': '/states/rivers',
    business: '/business',
    'business/lpg-distribution': '/business/lpg-distribution',
    fees: '/business/fees',
    'fees/cac-fees-2025': '/business/fees#cac-fees-2025',
    guide: '/guide',
    'guide/pia-overview': '/guide/pia-overview',
    'guide/about-citing': '/about#about-citing',
    licensing: '/licensing',
    'licensing/ppl-201': '/licensing#ppl-201',
    calendar: '/calendar',
    'calendar/filing-day': '/calendar#filing-day',
    'glossary/mmscf': '/glossary/mmscf',
    'catalogue/crude': '/catalogue/crude',
    'sources/gas': '/sources/gas',
    changes: '/changes',
    about: '/about',
    ask: '/ask',
    search: '/search',
    'https://publisher.example/a': 'https://publisher.example/a',
  };
  for (const [link, address] of Object.entries(addresses)) assert.equal(linkAddress(link), address);
  for (const link of ['javascript:alert(1)', 'http://publisher.example/', '//other.example', 'x'])
    assert.throws(() => linkAddress(link), RangeError, link);
});

test('a link can carry more than its record', () => {
  assert.equal(
    linkAddress('explore', { s: ['crude', 'gas'], from: '2025-01' }),
    '/explore?s=crude,gas&from=2025-01',
  );
  assert.equal(linkAddress('map/bonny', { view: 'list' }), '/map?asset=bonny&view=list');
  assert.equal(
    linkAddress('search', { q: 'oil & gas, "Bonny"' }),
    '/search?q=oil%20%26%20gas,%20%22Bonny%22',
  );
  assert.equal(linkAddress('fees/a', { x: 1 }), '/business/fees?x=1#a');
  assert.equal(linkAddress('glossary', { q: 'gas' }, 'converter'), '/glossary?q=gas#converter');
  // A record that has a place of its own on a page keeps it.
  assert.equal(linkAddress('fees/a', {}, 'top'), '/business/fees#a');
  assert.equal(queryText({ a: '', b: undefined, c: [], d: 0 }), '?d=0');
  assert.equal(queryText({}), '');
});

test('the layers of the map are the ones in data/', () => {
  const layers = JSON.parse(
    readFileSync(new URL('../../../data/layers.json', import.meta.url), 'utf8'),
  ) as { id: string; group: string }[];
  const ids = (list: { id: string }[]) => list.map(({ id }) => id).sort();
  assert.deepEqual([...mapLayers].sort(), ids(layers));
  assert.deepEqual([...gasLayers].sort(), ids(layers.filter(({ group }) => group === 'gas')));
});
