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

test('every section of the guide on methods is linked from what is said about checking', () => {
  const [section] = page.all('#about-checking');
  assert.ok(section);
  for (const { id, title } of site.data.guide.filter(({ guide }) => guide === 'methods'))
    assert.ok(
      page.all(`a[href="/guide/${id}"]`, section).some((link) => page.text(link) === title),
      id,
    );
});

test('the page says when the sources were checked and when its text was reviewed', () => {
  const [oldest] = sections.map(({ reviewedOn }) => reviewedOn).sort();
  assert.ok(oldest);
  const about = page.text('aside[aria-label="About this page"]');
  assert.ok(about.includes(`Sources checked${formatDate(site.data.site.checkedOn)}`));
  assert.ok(about.includes(`Text reviewed${formatDate(oldest)}`));
});

test('a public address is shown when the site has one, and nothing stands in for it', async () => {
  const contactOf = async (contact?: { label: string; url: string }) => {
    const own = { ...site.data.site };
    delete own.contact;
    const data = { ...site.data, site: contact ? { ...own, contact } : own };
    const aside = (await (await openSite({ data })).open('/about')).all(
      'aside[aria-label="About this page"] a',
    );
    return aside.map(({ attribs }) => attribs['href']);
  };
  assert.deepEqual(await contactOf(), []);
  const url = 'https://site.example/contact';
  assert.deepEqual(await contactOf({ label: 'Write to the editor', url }), [url]);
});
