// The list of sources and the page of each one, as the worker writes them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate, formatLocator } from '../../../../src/shared/format.ts';
import { linkAddress } from '../../../../src/shared/links.ts';
import type { SiteData } from '../../../../src/shared/types.ts';
import { openSite, type Page } from '../site.ts';

const site = await openSite();
const { sources, glossary, guide, series, releases } = site.data;
const find = (words: string, rest = '') =>
  site.open(`/sources?q=${encodeURIComponent(words)}${rest}`);
const titles = (page: Page) => page.all('#sources tbody th > a').map((link) => page.text(link));
const count = (page: Page) => page.text('.live-form [role="status"]');
const publisherIds = (page: Page) =>
  page
    .all('#sources tbody th > a')
    .map(({ attribs }) => sources.find(({ id }) => attribs['href'] === `/sources/${id}`))
    .map((source) => source?.publisherId);

/** Opens every part of a list, one after the other, as a reader would. */
async function openAll(address: string): Promise<Page[]> {
  const page = await site.open(address);
  const next = page.all('.pager a').find((link) => page.text(link).startsWith('Next'));
  return next ? [page, ...(await openAll(next.attribs['href'] ?? ''))] : [page];
}

// ---------- The list ----------

test('the parts of the list have every source once, and each says where it stands', async () => {
  const parts = await openAll('/sources');
  const all = parts.flatMap(titles);
  assert.deepEqual([...all].sort(), sources.map(({ title }) => title).sort());
  let before = 0;
  for (const [index, page] of parts.entries()) {
    const shown = titles(page).length;
    assert.ok(
      page
        .text('.sources-parts')
        .startsWith(
          `Sources ${before + 1} to ${before + shown} of ${sources.length}. This is page ${index + 1} of ${parts.length}.`,
        ),
    );
    before += shown;
  }
  assert.equal(count(await site.open('/sources')), `${sources.length} sources`);
});

test('the sources that support most of the site come first', async () => {
  const numbers = (await openAll('/sources'))
    .flatMap((page) => page.all('#sources tbody td:last-child').map((cell) => page.text(cell)))
    .map((text) =>
      text === 'Further reading' ? 0 : Number(/^(\d+) entr(y|ies)$/.exec(text)?.[1]),
    );
  assert.equal(numbers.length, sources.length);
  assert.deepEqual(
    numbers,
    [...numbers].sort((a, b) => b - a),
  );
});

test('a kind leaves only its own sources', async () => {
  const laws = sources.filter(({ kind }) => kind === 'legal');
  const parts = await openAll('/sources?kind=legal');
  assert.deepEqual(parts.flatMap(titles).sort(), laws.map(({ title }) => title).sort());
  const [first] = parts;
  assert.ok(first);
  assert.equal(count(first), `${laws.length} of ${sources.length} sources`);
  assert.equal(first.one('#sources-kind option[selected]').attribs['value'], 'legal');
  assert.match(first.text('title'), /^Laws and regulations: sources/);
});

test('the name of a publisher finds all of its documents', async () => {
  for (const words of ['NUPRC', 'Nigerian Upstream Petroleum Regulatory Commission']) {
    const found = (await openAll(`/sources?q=${encodeURIComponent(words)}`)).flatMap(publisherIds);
    const own = sources.filter(({ publisherId }) => publisherId === 'nuprc').length;
    assert.equal(found.filter((id) => id === 'nuprc').length, own, words);
  }
});

test('words of a title find the document, also with a mistake in one of them', async () => {
  assert.match(titles(await find('petroleum industry act'))[0] ?? '', /^Petroleum Industry Act/);
  const corrected = await find('gazete');
  assert.match(corrected.text('#sources'), /^No source has “gazete”\. These are for “gazette”\./);
});

test('when nothing is found, the page says so and names a way on', async () => {
  const nothing = await find('zzzz');
  assert.equal(count(nothing), `0 of ${sources.length} sources`);
  assert.equal(nothing.text('#sources .message-title'), 'No source matches “zzzz”');
  assert.equal(nothing.one('#sources a').attribs['href'], '/search?q=zzzz');
  // There are some, but not of this kind.
  const elsewhere = await find('nuprc', '&kind=geodata');
  assert.match(elsewhere.text('#sources'), /\d+ sources of other kinds do\./);
  assert.equal(elsewhere.one('#sources a').attribs['href'], '/sources?q=nuprc');
});

test('a wrong kind and a part that the list does not have give a notice and a list', async () => {
  const page = await site.open('/sources?kind=books&part=900');
  const notices = page.all('.notice-address p').map((notice) => page.text(notice));
  assert.equal(notices.length, 2);
  assert.match(notices[0] ?? '', /asks for the kind “books”.*shows “All kinds” instead/);
  assert.match(notices[1] ?? '', /asks for page 900 of the list, which has \d+\. This is the last/);
  assert.ok(titles(page).length > 0);
  assert.equal((await site.open('/sources?part=x')).all('.notice-address p').length, 1);
});

test('the parts of a filtered list keep the filter', async () => {
  const page = await site.open('/sources?kind=reference');
  const [next] = page.all('.pager a');
  assert.ok(next, 'the list is short now: take a kind with more sources');
  assert.match(next.attribs['href'] ?? '', /^\/sources\?kind=reference&part=2$/);
});

// ---------- One source ----------

const pages = new Map(
  await Promise.all(
    sources.map(async ({ id }) => [id, await site.open(`/sources/${id}`)] as const),
  ),
);
const pageOf = (id: string): Page => {
  const page = pages.get(id);
  assert.ok(page, id);
  return page;
};

test('the page of a source says who publishes it, when it was read, and opens it', () => {
  for (const { id, title, publisher, url, checkedOn, published, gaps } of sources) {
    const page = pageOf(id);
    assert.equal(page.text('h1'), title.replace(/\s+/g, ' '));
    assert.equal(page.text('.lede'), publisher);
    assert.ok(page.all(`main a.button[href="${url.replaceAll('"', '\\"')}"]`).length, id);
    const facts = page.text(page.all('aside')[0] ?? 'aside');
    assert.ok(facts.includes(formatDate(checkedOn)), id);
    if (!/^\d{4}(-\d{2}){0,2}$/.test(published))
      assert.ok(
        facts.includes(published.replace(/\s+/g, ' ').replace(/\.$/, '')),
        `${id}: ${published}`,
      );
    assert.ok(page.text('#about').includes(gaps.replace(/\s+/g, ' ')), id);
  }
});

test('it lists what relies on it, with the place in the source', () => {
  /** Whether the page of a source has the link, with the place beside it. */
  const expectSupport = (source: string, to: string, locator?: string) => {
    const page = pageOf(source);
    const [link] = page.all(`#supports a[href="${to}"]`);
    assert.ok(link, `${source} lacks ${to}`);
    if (!locator) return;
    const [row] = page.all(`#supports tr:has(a[href="${to}"])`);
    assert.ok(row && page.text(row).includes(formatLocator(locator).replace(/\s+/g, ' ')), locator);
  };
  for (const { id, cites } of glossary)
    for (const { source, locator } of cites) expectSupport(source, `/glossary/${id}`, locator);
  for (const { id, paragraphs } of guide)
    for (const { cites } of paragraphs)
      for (const { source, locator } of cites)
        expectSupport(source, linkAddress(`guide/${id}`), locator);
  for (const { id, source } of series) expectSupport(source, `/catalogue/${id}`);
});

test('no entry is listed twice, and the number is the one of the list', async () => {
  const numbers = new Map<string, string>();
  for (const page of await openAll('/sources'))
    for (const row of page.all('#sources tbody tr'))
      numbers.set(
        page.one('th > a', row).attribs['href'] ?? '',
        page.text(page.one('td:last-child', row)),
      );
  for (const { id } of sources) {
    const links = pageOf(id)
      .all('#supports a')
      .map(({ attribs }) => attribs['href']);
    assert.equal(new Set(links).size, links.length, id);
    const text = numbers.get(`/sources/${id}`) ?? '';
    if (links.length) assert.equal(text.split(' ')[0], String(links.length), id);
    else {
      assert.equal(text, 'Further reading');
      assert.match(pageOf(id).text('#supports'), /for further reading/);
    }
  }
});

test('the page says what came of the last check of the link, and when a person has to look', () => {
  for (const { id, link } of sources) {
    const page = pageOf(id);
    const text = page.text('main');
    assert.ok(text.includes(formatDate(link.checkedOn)), id);
    if (link.note) assert.ok(text.includes(link.note.replace(/\s+/g, ' ')), id);
    assert.equal(
      /Open the link to see whether it still works/.test(text),
      link.status === 'by-hand',
    );
    assert.equal(/did not answer/.test(text), link.status === 'unreachable', id);
  }
});

test('an address that no longer works is not the first thing to press', async () => {
  const [first, ...others] = sources;
  assert.ok(first);
  const dead = { ...first, link: { ...first.link, status: 'dead' as const } };
  const changed = await openSite({ data: { ...site.data, sources: [dead, ...others] } });
  const page = await changed.open(`/sources/${first.id}`);
  assert.match(page.text('main'), /The address no longer works\./);
  assert.equal(page.all('main .button-main').length, 0);
});

test('a document that gave nothing on the day of the check is not called read', async () => {
  const [first, ...others] = sources;
  assert.ok(first);
  const { checkedOn } = first;
  const open = async (changed: SiteData['sources'][number]) => {
    const opened = await openSite({ data: { ...site.data, sources: [changed, ...others] } });
    return (await opened.open(`/sources/${first.id}`)).text('main');
  };
  const link = { ...first.link, status: 'unreachable' as const, checkedOn };
  assert.doesNotMatch(
    await open({ ...first, link }),
    /Read for this site|\(read on|Copy the citation/,
  );
  // It was read earlier, and only the last check of the address failed.
  const read = await open({ ...first, checkedOn: '2024-01-01', link });
  assert.match(read, /Read for this site/);
  assert.match(read, /\(read on 1 January 2024\)/);
});

test('the internal note on the terms reaches no page', () => {
  for (const { id, terms } of sources) {
    const page = pageOf(id);
    if (terms.status === 'stated') {
      assert.match(page.text('#terms'), /The publisher states: “/);
      // The words of a publisher do not say what this site does with the source.
      if (terms.policy !== 'publish') assert.match(page.text('#terms'), /” This site /, id);
    } else if (terms.statement)
      assert.ok(!page.text('main').includes(terms.statement.replace(/\s+/g, ' ')), id);
  }
});

test('the files that were read have their checksum', () => {
  for (const { source, sha256, fileUrl } of releases) {
    const page = pageOf(source);
    assert.ok(page.text('#files').includes(sha256), source);
    assert.ok(
      page.all('#files a').some(({ attribs }) => attribs['href'] === fileUrl),
      source,
    );
  }
});

test('a page leads to the other documents of its publisher, and all of them are found', async () => {
  const group = sources.filter(({ publisherId }) => publisherId === 'cbn');
  assert.ok(group.length > 1);
  const page = pageOf(group[0]?.id ?? '');
  const link = page.one('#next a[href^="/sources?q="]');
  const found = await openAll(link.attribs['href'] ?? '');
  assert.equal(found.flatMap(publisherIds).filter((id) => id === 'cbn').length, group.length);
});

test('a source that does not exist gives the page for that', async () => {
  assert.equal((await site.fetch('/sources/no-such-source')).status, 404);
});

test('a source with more publishers of the same name is still found by its own', async () => {
  const [first] = sources;
  assert.ok(first);
  const data: SiteData = {
    ...site.data,
    sources: [
      ...sources,
      { ...first, id: 'made-up', title: 'A made-up document', publisher: 'The Zebra Bureau' },
    ],
  };
  const changed = await openSite({ data });
  assert.deepEqual(titles(await changed.open('/sources?q=zebra+bureau')), ['A made-up document']);
});
