import assert from 'node:assert/strict';
import test from 'node:test';
import { linkAddress, parseSiteLink } from '../../../src/shared/links.ts';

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
    'calendar/2026',
    'https://site.example/map',
  ])
    assert.equal(parseSiteLink(link), undefined, link);
});

test('a link leads to the page as it is today, or to the closest one', () => {
  const addresses = {
    home: '#overview',
    'explore/crude': '#overview',
    map: '#atlas',
    'map/bonny': '#atlas/bonny',
    'assets/bonny': '#atlas/bonny',
    'states/rivers': '#atlas',
    business: '#founders',
    'business/lpg-distribution': '#founders/lpg-distribution',
    'fees/cac-fees-2025': '#founders',
    'glossary/mmscf': '#sources',
    ask: '#assistant',
    'https://publisher.example/a': 'https://publisher.example/a',
  };
  for (const [link, address] of Object.entries(addresses)) assert.equal(linkAddress(link), address);
  assert.throws(() => linkAddress('javascript:alert(1)'), RangeError);
});
