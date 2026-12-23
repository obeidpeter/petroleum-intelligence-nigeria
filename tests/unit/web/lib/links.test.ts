import assert from 'node:assert/strict';
import test from 'node:test';
import { httpsUrl } from '../../../../src/web/lib/links.ts';

test('a complete https address is kept as it is', () => {
  for (const url of [
    'https://publisher.example',
    'https://publisher.example/a?b=c#d',
    'HTTPS://A.EXAMPLE/',
  ])
    assert.equal(httpsUrl(url), url);
});

test('every other address is refused', () => {
  for (const url of [
    'http://publisher.example/',
    'javascript:alert(1)',
    ' javascript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,hello',
    '//publisher.example/',
    '/data/public.json',
    'https://',
    'https:publisher.example',
    '',
  ])
    assert.equal(httpsUrl(url), undefined, JSON.stringify(url));
});
