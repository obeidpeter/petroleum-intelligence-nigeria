import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRobots } from '../../../scripts/lib/robots.ts';

const allows = (text: string, path: string) =>
  parseRobots(text, 'public-data-check').allows(new URL(path, 'https://site.example'));

test('without rules for this tool everything is allowed', () => {
  for (const text of [
    '',
    'Disallow: /',
    'User-agent: other\nDisallow: /',
    'User-agent: *\nDisallow:',
    '<!doctype html><title>Home</title>',
  ])
    assert.equal(allows(text, '/page'), true, text);
});

test('the group for this tool replaces the group for everybody', () => {
  const text =
    'User-agent: *\nDisallow: /all/\n\nUser-agent: other\nUser-agent: Public-Data-Check\nDisallow: /own/';
  assert.equal(allows(text, '/own/x'), false);
  assert.equal(allows(text, '/all/x'), true);
});

test('groups for the same tool are joined', () => {
  const text = 'User-agent: *\r\nDisallow: /a\r\nUser-agent: *\r\nDisallow: /b # reports';
  assert.equal(allows(text, '/a'), false);
  assert.equal(allows(text, '/b'), false);
  assert.equal(allows(text, '/c'), true);
});

test('the longest rule decides, and allow wins between equal ones', () => {
  const text = 'User-agent: *\nDisallow: /files\nAllow: /files/open\nDisallow: /same\nAllow: /same';
  assert.equal(allows(text, '/files/closed'), false);
  assert.equal(allows(text, '/files/open/1'), true);
  assert.equal(allows(text, '/same'), true);
});

test('wildcards, the end sign, queries and escaped characters', () => {
  const cases: [rule: string, path: string, allowed: boolean][] = [
    ['/*.pdf$', '/a/b.pdf', false],
    ['/*.pdf$', '/a/b.pdf?x=1', true],
    ['/*.pdf$', '/a.pdf/b.pdf', false],
    ['/*/upload/', '/x/upload/y', false],
    ['/*/upload/', '/upload/y', true],
    ['/page$', '/page', false],
    ['/page$', '/page/', true],
    ['/ab*ba$', '/aba', true],
    ['/*?q=', '/search?q=oil', false],
    ['/upload/', '/%75pload/x', false],
    ['/caf%C3%A9', '/café', false],
    ['/café', '/caf%C3%A9', false],
    ['/', '/%', false],
    ['/my%20files/', '/my%20files/a%E9.pdf', false],
    ['/my%20files/%ZZ', '/my%20files/%ZZ', false],
  ];
  for (const [rule, path, allowed] of cases)
    assert.equal(allows(`User-agent: *\nDisallow: ${rule}`, path), allowed, `${rule} ${path}`);
});

test('the crawl delay is read from the group that applies', () => {
  const delay = (text: string) => parseRobots(text, 'public-data-check').crawlDelay;
  assert.equal(delay('User-agent: *\nCrawl-delay: 5'), 5);
  assert.equal(delay('User-agent: other\nCrawl-delay: 5'), undefined);
  assert.equal(delay('User-agent: *\nCrawl-delay: soon'), undefined);
  assert.equal(delay('User-agent: *\nCrawl-delay:'), undefined);
});
