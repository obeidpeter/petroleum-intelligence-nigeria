import assert from 'node:assert/strict';
import test from 'node:test';
import { footerLinksFor, navigationFor } from '../../../src/web/shell/navigation.ts';

const pages = [
  { id: 'home', paths: ['/'] },
  { id: 'about', paths: ['/about'], nav: { order: 90, place: 'menu' as const } },
  { id: 'map', paths: ['/map'], nav: { order: 20, place: 'bar' as const } },
  {
    id: 'business',
    paths: ['/business', '/business/:id'],
    nav: { order: 30, place: 'bar' as const },
  },
];
const current = (path: string) =>
  navigationFor(pages, path).flatMap(({ to, current }) => (current ? [`${to} ${current}`] : []));

test('the pages with a place in the navigation come in their order', () => {
  assert.deepEqual(navigationFor(pages, '/'), [
    { label: 'Map', to: 'map', place: 'bar' },
    { label: 'Business', to: 'business', place: 'bar' },
    { label: 'About', to: 'about', place: 'menu' },
  ]);
});

test('the page itself and the page above it are marked', () => {
  assert.deepEqual(current('/map'), ['map page']);
  assert.deepEqual(current('/business'), ['business page']);
  assert.deepEqual(current('/business/lpg-distribution'), ['business true']);
  assert.deepEqual(current('/businesses'), []);
  assert.deepEqual(current('/'), []);
});

test('a page with another address can belong to one in the header', () => {
  const [, , map] = navigationFor(pages, '/assets/one', 'map').toReversed();
  assert.deepEqual(map, { label: 'Map', to: 'map', place: 'bar', current: 'true' });
});

test('a page in the navigation has its name in the list of labels', () => {
  const page = { id: 'nowhere', paths: ['/nowhere'], nav: { order: 1, place: 'menu' as const } };
  assert.throws(() => navigationFor([page], '/'), /labels\.ts has no name for the page nowhere/);
});

test('the footer leads only to pages that exist', () => {
  const links = (...paths: string[]) => footerLinksFor((path) => paths.includes(path));
  assert.deepEqual(links(), []);
  // How mistakes are corrected is a section of the page about the site.
  assert.deepEqual(
    links('/about').map(({ to }) => to),
    ['about', 'guide/about-corrections'],
  );
  assert.equal(links('/about', '/sources', '/changes', '/states').length, 5);
});
