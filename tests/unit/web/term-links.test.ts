import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { makeSite } from '../../../src/web/lib/site.ts';
import { linkTerms } from '../../../src/web/lib/term-links.ts';

const site = makeSite(siteData(await loadData(join(root, 'data'))));
type Parts = ReturnType<typeof linkTerms>[number];
const linked = (parts: Parts | undefined = []) =>
  parts.flatMap((part) => (typeof part === 'string' ? [] : [part]));
const plain = (parts: Parts | undefined = []) =>
  parts.map((part) => (typeof part === 'string' ? part : part.text)).join('');

test('a term has its link where the page uses it first, and not again', () => {
  const [first, second] = linkTerms(site, [
    'Condensate is lighter than crude oil, and condensate comes with gas.',
    'Crude oil and condensate are counted by NUPRC.',
  ]);
  assert.deepEqual(linked(first), [
    { text: 'Condensate', to: 'glossary/condensate' },
    { text: 'crude oil', to: 'glossary/crude-oil' },
  ]);
  assert.deepEqual(linked(second), [{ text: 'NUPRC', to: 'glossary/nuprc' }]);
});

test('a page does not link a term that it explains itself', () => {
  const [parts] = linkTerms(site, ['NUPRC counts condensate.'], ['condensate']);
  assert.deepEqual(
    linked(parts).map(({ to }) => to),
    ['glossary/nuprc'],
  );
});

test('only whole words count, the longest name wins, and an abbreviation keeps its capitals', () => {
  const [parts] = linkTerms(site, [
    'The precondensates of the domestic gas delivery obligation, and pms in small letters.',
  ]);
  assert.deepEqual(
    linked(parts).map(({ text }) => text),
    ['domestic gas delivery obligation'],
  );
});

test('a verb that looks like a term has no link', () => {
  const [verb, noun] = linkTerms(site, [
    'The regulator reserves the right to wait.',
    'The reserves of a field are an estimate.',
  ]);
  assert.deepEqual(linked(verb), []);
  assert.deepEqual(linked(noun), [{ text: 'reserves', to: 'glossary/reserves' }]);
});

test('the words of every text of the guide and the calendar stay as they are', () => {
  const pages = [
    ...site.guide.map(({ paragraphs }) => paragraphs.map(({ text }) => text)),
    site.calendar.map(({ text }) => text),
  ];
  let count = 0;
  for (const texts of pages) {
    const all = linkTerms(site, texts);
    assert.deepEqual(all.map(plain), texts);
    const targets = all.flatMap(linked).map(({ to }) => to);
    assert.equal(new Set(targets).size, targets.length);
    count += targets.length;
  }
  assert.ok(count > pages.length, 'a page has more than one term on average');
});
