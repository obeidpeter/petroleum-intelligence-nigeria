import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate } from '../../../../src/shared/format.ts';
import { openSite } from '../site.ts';

const site = await openSite({ today: '2027-01-05' });
const page = await site.open('/about');
const sections = site.data.guide
  .filter(({ guide }) => guide === 'about')
  .toSorted((a, b) => a.order - b.order);

test('every section about the site is there, in order, with its text', () => {
  assert.ok(sections.length >= 8);
  assert.deepEqual(
    page.all('main section').map(({ attribs }) => attribs['id']),
    sections.map(({ id }) => id),
  );
  for (const { id, title, summary, paragraphs } of sections) {
    const [section] = page.all(`#${id}`);
    assert.ok(section);
    assert.equal(page.text(page.one('h2', section)), title);
    const text = page.text(section);
    assert.ok(page.text('main').includes(summary), summary);
    for (const paragraph of paragraphs) {
      assert.ok(text.includes(paragraph.text.replace(/\s+/g, ' ')), paragraph.text);
      for (const { source, locator = '' } of paragraph.cites) {
        const { url } = site.data.sources.find((item) => item.id === source) ?? {};
        assert.ok(page.all('a', section).some(({ attribs }) => attribs['href'] === url));
        assert.ok(text.includes(locator));
      }
    }
  }
});

test('what the site is for stands at the top and is not said twice', () => {
  assert.equal(page.text('main').split(sections[0]?.summary ?? '').length, 2);
});

test('the list at the top leads to every section', () => {
  assert.deepEqual(
    page.all('nav[aria-label="On this page"] a').map(({ attribs }) => attribs['href']),
    sections.map(({ id }) => `#${id}`),
  );
});

test('the citation names the day on which the page was opened', () => {
  assert.match(page.text('#about-citation'), new RegExp(`${formatDate('2027-01-05')}\\.$`));
  assert.equal(page.one('button[data-copy="#about-citation"]').attribs['type'], 'button');
});

test('a page without a public contact offers none', () => {
  const contact = site.data.site.contact;
  assert.equal(/Report an error:/.test(page.text('main')), contact !== undefined);
});
