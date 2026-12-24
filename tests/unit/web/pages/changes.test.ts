// The page of the changes, as the worker writes it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate } from '../../../../src/shared/format.ts';
import { linkAddress } from '../../../../src/shared/links.ts';
import type { SiteData } from '../../../../src/shared/types.ts';
import { openSite } from '../site.ts';

const site = await openSite();
const { changes } = site.data;
const page = await site.open('/changes');
type Change = SiteData['changes'][number];

const open = async (records: SiteData['changes']) =>
  (await openSite({ data: { ...site.data, changes: records } })).open('/changes');
/** Made-up changes, one a day, the newest first. */
const made = (count: number, kind: Change['kind'] = 'data'): Change[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `made-${index}`,
    date: new Date(Date.UTC(2025, 11, 31 - index)).toISOString().slice(0, 10),
    kind,
    title: `Made-up change ${index}`,
    text: 'Something is new.',
  }));

test('every change has its title, its text and its links, and its own address', () => {
  assert.ok(changes.length > 0);
  for (const { id, title, text, links = [] } of changes) {
    const entry = page.one(`li[id="${id}"]`);
    assert.equal(page.text(page.one('h3', entry)), title);
    assert.ok(page.text(entry).includes(text.replace(/\s+/g, ' ')), id);
    const shown = page.all('.changes-links a', entry).map(({ attribs }) => attribs['href']);
    assert.deepEqual(
      shown,
      links.map((link) => linkAddress(link)),
    );
  }
});

test('the days stand in order, the newest first, and the top names it', () => {
  const days = [...new Set(changes.map(({ date }) => date))].sort().reverse();
  const heads = page.all('main h2').map((head) => page.text(head));
  assert.deepEqual(heads.slice(0, days.length), days.map(formatDate));
  assert.ok(page.text('.lede').includes(formatDate(days[0] ?? '')));
});

test('links with the same name say where each one leads', () => {
  for (const entry of page.all('.changes-list > li')) {
    const links = page.all('.changes-links li', entry).map((item) => page.text(item));
    assert.equal(new Set(links).size, links.length, links.join(', '));
  }
});

test('a correction is named at the top and leads to its entry', async () => {
  const [change] = made(1, 'correction');
  assert.ok(change);
  const corrected = await open([
    ...made(3),
    { ...change, id: 'fixed', title: 'A figure was wrong' },
  ]);
  const link = corrected.one('aside a[href="#fixed"]');
  assert.equal(corrected.text(link), 'A figure was wrong');
  assert.match(corrected.text('li[id="fixed"]'), /^Correction/);
  const none = await open(made(3));
  assert.match(none.text('aside'), /None among these changes/);
});

test('the feed is offered, and it has what the page leaves out', async () => {
  assert.ok(page.all('main a[href="/feed.xml"]').length);
  assert.equal(page.all('.changes-rest').length, 0);
  const long = await openSite({ data: { ...site.data, changes: made(100) } });
  const cut = await long.open('/changes');
  const shown = cut.all('.changes-list > li').length;
  assert.ok(shown < 100);
  assert.match(cut.text('.changes-rest'), new RegExp(`newest ${shown} of 100 changes`));
  assert.ok((await (await long.fetch('/feed.xml')).text()).includes('Made-up change 99'));
});

test('the entries of the feed lead to entries of the page', async () => {
  const feed = await (await site.fetch('/feed.xml')).text();
  const places = [...feed.matchAll(/\/changes#([a-z0-9-]+)/g)].map(([, id]) => id);
  assert.ok(places.length);
  for (const id of places) assert.ok(page.one(`li[id="${id}"]`), id);
});

test('before the first change the page says so', async () => {
  const empty = await open([]);
  assert.match(empty.text('main'), /Nothing has changed since the site began/);
});
