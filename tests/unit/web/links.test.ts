import assert from 'node:assert/strict';
import test from 'node:test';
import { h, type ComponentType } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { importModule } from '../../../scripts/lib/bundle.ts';

const { SiteLink, FileLink, JumpLink } = await importModule<
  typeof import('../../../src/web/components/link/site-link.tsx')
>('src/web/components/link/site-link.tsx');
const { ExternalLink } = await importModule<
  typeof import('../../../src/web/components/link/external-link.tsx')
>('src/web/components/link/external-link.tsx');

const draw = <Props extends object>(Part: ComponentType<Props>, props: Omit<Props, 'children'>) =>
  renderToString(h(Part as ComponentType<object>, props, 'Text'));

test('a site link has the address of its page', () => {
  assert.equal(
    draw(SiteLink, { to: 'glossary/mmscf', class: 'x', 'aria-current': 'page' }),
    '<a class="x" aria-current="page" href="/glossary/mmscf">Text</a>',
  );
  assert.equal(
    draw(SiteLink, { to: 'explore', query: { s: ['crude', 'gas'], from: '2025-01' } }),
    '<a href="/explore?s=crude,gas&amp;from=2025-01">Text</a>',
  );
  for (const to of ['https://publisher.example/', '//other.example', 'javascript:alert(1)', 'x'])
    assert.throws(() => draw(SiteLink, { to }), RangeError, to);
});

test('an island can follow a site link itself, but not one for a new tab', () => {
  let followed = 0;
  const link = SiteLink({ to: 'map/x', onFollow: () => followed++, children: 'Text' });
  const { href, onClick } = link.props as { href: string; onClick: (event: unknown) => void };
  assert.equal(href, '/map?asset=x');
  const press = (key?: 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey') => {
    let isStopped = false;
    onClick({ ...(key ? { [key]: true } : {}), preventDefault: () => (isStopped = true) });
    return isStopped;
  };
  assert.equal(press(), true);
  assert.equal(followed, 1);
  for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey'] as const)
    assert.equal(press(key), false, key);
  assert.equal(followed, 1);
  // Without an island there is nothing to press for.
  assert.ok(!('onClick' in SiteLink({ to: 'map/x', children: 'Text' }).props));
});

test('a link to a file stays on this site', () => {
  assert.equal(
    draw(FileLink, { href: '/data/v1/series/gas.csv', download: true }),
    '<a href="/data/v1/series/gas.csv" download>Text</a>',
  );
  assert.equal(draw(FileLink, { href: '/feed.xml' }), '<a href="/feed.xml">Text</a>');
  for (const href of ['//other.example/a', '/\\other.example', '/', 'https://a.example/'])
    assert.throws(() => draw(FileLink, { href: href as '/x' }), RangeError, href);
  assert.equal(draw(JumpLink, { to: 'main' }), '<a href="#main">Text</a>');
});

test('an address of another site is a link only when it is safe to open', () => {
  for (const href of [
    'https://publisher.example/a?b=1#page=2',
    'HTTPS://publisher.example/',
    'mailto:corrections@site.example',
  ])
    assert.equal(draw(ExternalLink, { href }), `<a href="${href}">Text</a>`);
  for (const href of [
    'http://publisher.example/',
    'javascript:alert(1)',
    ' javascript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,x',
    '//other.example/',
    '/about',
    'https://regulator.example@other.example/',
    'https://',
    'mailto:a@b.example?body=x',
    '',
  ])
    assert.equal(draw(ExternalLink, { href }), 'Text', href);
});
