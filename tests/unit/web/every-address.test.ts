// Opens every address of every page and checks what holds for all of them.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import type { ChildNode, ParentNode } from 'domhandler';
import { listStyles, root } from '../../../scripts/lib/bundle.ts';
import { kindsOn, linkAddress, pageNames } from '../../../src/shared/links.ts';
import { listMeasures } from '../../../src/shared/measures.ts';
import { oncePer } from '../../../src/shared/once.ts';
import { openSite, origin, textOf, type Element, type Page, type Site } from './site.ts';

const extraPages = 'tests/fixtures/pages';
const site = await openSite({ extraPages });
const styles = await listStyles(extraPages);
const classesIn = async (paths: string[]) => {
  const sheets = await Promise.all(paths.map((path) => readFile(join(root, path), 'utf8')));
  return new Set([...sheets.join('\n').matchAll(/\.([a-z][\w-]*)/g)].map(([, name = '']) => name));
};
const shared = await classesIn(styles.shared);
/** The classes that only one type of page has, by its id. */
const own = new Map<string, Set<string>>();
for (const [id, paths] of Object.entries(styles.pages)) own.set(id, await classesIn(paths));
const pages = site.pages.listPages(site.data);
const addresses = pages.flatMap((page) => page.addresses);
const opened = new Map<string, Page>();
/** The parameters that each page asks for, by the name of its folder. */
const parameters = new Map<string, Set<string>>();
for (const { id, addresses: own, examples } of pages) {
  const names = new Set<string>();
  parameters.set(id, names);
  for (const address of [...own, ...examples])
    await noteParameters(names, async () => opened.set(address, await site.open(address)));
}

/** Adds the names that a page looks up in its query while a task runs. */
async function noteParameters(names: Set<string>, task: () => Promise<unknown>) {
  const { getAll } = URLSearchParams.prototype;
  URLSearchParams.prototype.getAll = function (name) {
    names.add(name);
    return getAll.call(this, name);
  };
  try {
    await task();
  } finally {
    URLSearchParams.prototype.getAll = getAll;
  }
}

/** Runs a check on each page and names the addresses that fail it, a few at most. */
function onEveryPage(name: string, check: (page: Page, address: string) => void) {
  test(name, () => {
    const problems: string[] = [];
    for (const [address, page] of opened)
      try {
        check(page, address);
      } catch (error) {
        problems.push(`${address}: ${(error as Error).message}`);
      }
    const more = problems.length > 5 ? [`and ${problems.length - 5} more`] : [];
    assert.equal(problems.length, 0, [...problems.slice(0, 5), ...more].join('\n'));
  });
}

test('every page lists its addresses, once and in their one spelling', async () => {
  assert.equal(new Set(addresses).size, addresses.length);
  for (const { id, paths, addresses: own, examples } of pages) {
    const found = new Set(own.map((address) => site.pages.findPage(address)?.pattern));
    // A path without an address of its own sends every reader to another page.
    const moved = paths.filter((path) => !found.has(path));
    for (const path of moved)
      assert.equal((await site.fetch(path)).status, 303, `${path} of ${id}`);
    for (const pattern of found)
      assert.ok(pattern && paths.includes(pattern), `an address of ${id} is no path of it`);
    for (const address of examples) {
      const [path = '', query] = address.split('?');
      assert.ok(own.includes(path) && query, `${address} is no example of ${id}`);
    }
  }
});

test('an id that no record has gives the page for that', async () => {
  for (const { paths } of pages)
    for (const path of paths.filter((pattern) => pattern.includes(':'))) {
      const address = path.replace(/:[^/]+/g, 'no-such-record');
      const answer = await site.fetch(address);
      assert.equal(answer.status, 404, address);
      assert.match(answer.headers.get('content-type') ?? '', /^text\/html/, address);
      assert.equal((await answer.text()).split('<h1').length, 2, address);
    }
});

test('every parameter is in an example, has one name, and a wrong value gets a notice', async () => {
  for (const { id, examples } of pages) {
    const names = parameters.get(id) ?? new Set();
    const used = examples.flatMap((address) => [...new URL(address, origin).searchParams.keys()]);
    assert.deepEqual([...new Set(used)].sort(), [...names].sort(), `the examples of ${id}`);
    // One module can have a list and a page for each record, which read different parameters.
    const wrong = examples.flatMap((example) => {
      const { pathname, searchParams } = new URL(example, origin);
      // Too long for words, and no value of any other kind.
      return [...searchParams.keys()].map(
        (name) => [name, `${pathname}?${name}=${'x'.repeat(300)}`] as const,
      );
    });
    for (const [name, address] of new Map(wrong.map((item) => [item[1], item])).values()) {
      const notices = (await site.open(address)).all(`[data-notice-about="${name}"]`);
      assert.equal(notices.length, 1, `${address} has no AddressNotice`);
    }
  }
});

onEveryPage(
  'each field of a filter is a parameter of the page that it leads to',
  (page, address) => {
    // The gallery has fields without a page behind them.
    if (address === '/gallery') return;
    for (const form of page.all('form:not([method="post"])')) {
      const path = new URL(form.attribs['action'] ?? '', origin + address).pathname;
      const target = pages.find(({ paths }) =>
        paths.includes(site.pages.findPage(path)?.pattern ?? ''),
      );
      if (!target) continue; // The test of the links says so when it is no page.
      for (const { attribs } of page.all('[name]', form))
        assert.ok(
          parameters.get(target.id)?.has(attribs['name'] ?? ''),
          `${path} does not read "${attribs['name']}"`,
        );
    }
  },
);

/** The words that the site itself says, and not the title of a document or the text of a record. */
const ownWords = 'h1, legend, label, th, dt, summary, button, caption, nav a, .page-top-place a';

onEveryPage('the content rules hold for the headings and labels of the page', (page) => {
  const recorded = textsOf(site.data);
  for (const element of [...page.all('h1, h2, h3'), ...page.all(ownWords)]) {
    const text = textOf(element);
    // No em dash, no exclamation mark, no hyphen in place of a minus.
    const found = /\u2014|!|(^|\s)-\d/.exec(text);
    assert.ok(!found || recorded.includes(text), `"${found?.[0]}" in "${text}"`);
  }
});

/** Every text in the records, one after the other. */
const textsOf = oncePer((data: object) => JSON.stringify(data));

onEveryPage('a measure has the same name in every heading, table and link', (page, address) => {
  // The glossary explains some of the names that the publishers use, each as a term.
  const terms = new Set(site.data.glossary.map(({ term }) => term));
  const isTerm = (element: Element, text: string) =>
    terms.has(text) &&
    (address.startsWith('/glossary') || page.all('a[href^="/glossary/"]', element).length > 0);
  const longer = new Map(
    site.data.series.flatMap(({ id, name, shortName }) =>
      name === shortName ? [] : [[name, id] as const],
    ),
  );
  const named = [...page.all('h1, h2, h3, h4, th, dt, legend, label b, .chips-item > span')];
  for (const element of [...named, ...page.all('a[href^="/catalogue/"], a[href^="/explore"]')]) {
    const text = textOf(element).split(',')[0] ?? '';
    assert.ok(
      !longer.has(text) || isTerm(element, text),
      `${longer.get(text)} is called "${text}"`,
    );
  }
});

test('no two pages share a title or a description', () => {
  for (const selector of ['title', 'meta[name="description"]']) {
    const known = new Map<string, string>();
    for (const [address, page] of opened) {
      if (address.includes('?')) continue; // The same page, or a part of it.
      const element = page.one(selector);
      const text = element.attribs['content'] ?? textOf(element);
      assert.equal(known.get(text), undefined, `${address} has the ${selector} "${text}" too`);
      known.set(text, address);
    }
  }
});

onEveryPage('titles and descriptions fit where they are shown', (page) => {
  const title = page.text('title');
  const description = page.one('meta[name="description"]').attribs['content'] ?? '';
  assert.ok(title.length > 5 && title.length <= 65, `${title.length} characters: ${title}`);
  assert.ok(
    description.length > 20 && description.length <= 160,
    `${description.length} characters: ${description}`,
  );
});

onEveryPage('there is one h1, and no level of heading is left out', (page, address) => {
  // The gallery shows the tops of other pages.
  if (address !== '/gallery') assert.ok(textOf(page.one('h1')));
  let last = 0;
  for (const heading of page.all('h1, h2, h3, h4, h5, h6')) {
    const level = Number(heading.name[1]);
    assert.ok(textOf(heading), 'a heading is empty');
    assert.ok(level <= last + 1, `h${level} "${textOf(heading)}" follows h${last}`);
    last = level;
  }
});

onEveryPage('every class has a style in one of the two sheets of the page', (page, address) => {
  const { pathname } = new URL(address, origin);
  const { pattern = '' } = site.pages.findPage(pathname) ?? {};
  const { id = '' } = pages.find(({ paths }) => paths.includes(pattern)) ?? {};
  const used = page.all('[class]').flatMap(({ attribs }) => attribs['class']?.split(/\s+/) ?? []);
  const known = (name: string) => shared.has(name) || own.get(id)?.has(name);
  assert.deepEqual([...new Set(used.filter((name) => name && !known(name)))], []);
});

/** Attributes that name other elements by their id. */
const references = [
  'for',
  'aria-labelledby',
  'aria-describedby',
  'aria-controls',
  'list',
  'headers',
];

onEveryPage('ids are there once, and every reference finds its element', (page) => {
  const ids = page.all('[id]').map((element) => element.attribs['id'] ?? '');
  const twice = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual(twice, []);
  for (const name of references)
    for (const element of page.all(`[${name}]`))
      for (const id of (element.attribs[name] ?? '').split(' '))
        assert.ok(ids.includes(id), `${name}="${id}" names nothing`);
  for (const { attribs } of page.all('[data-copy^="#"]'))
    assert.ok(ids.includes(attribs['data-copy']?.slice(1) ?? ''), 'a button copies nothing');
  for (const form of page.all('[data-live-form]'))
    assert.ok(ids.includes(form.attribs['data-live-form'] ?? ''), 'a live form has no results');
});

onEveryPage('nothing in the HTML is blocked by the security policy', (page) => {
  assert.deepEqual(
    page.all('[style], style, base, iframe, object, embed').map(({ name }) => name),
    [],
  );
  for (const script of page.all('script'))
    assert.ok(script.attribs['src'] || script.attribs['type'] === 'application/json');
  for (const element of page.all('*'))
    assert.ok(!Object.keys(element.attribs).some((name) => /^on/.test(name)), 'an inline handler');
});

/** The text that a reader can see or hear, without the JSON beside the islands. */
const readable = (page: Page): string[] => [
  ...page
    .all('title, body *')
    .flatMap((element) =>
      element.name === 'script'
        ? []
        : element.children.flatMap((child) => (child.type === 'text' ? child.data : [])),
    ),
  ...page
    .all('*')
    .flatMap(({ attribs }) =>
      ['aria-label', 'alt', 'title', 'placeholder', 'content', 'value', 'href'].flatMap(
        (name) => attribs[name] ?? [],
      ),
    ),
];

onEveryPage('no value that code has forgotten shows', (page) => {
  for (const text of readable(page)) {
    const found = /\bundefined\b|\bNaN\b|\bnull\b(?! and void)|\[object|\bInfinity\b/.exec(text);
    assert.ok(!found, `"${found?.[0]}" in "${text.trim()}"`);
  }
});

const isElement = (node: ChildNode): node is Element => 'attribs' in node;

/** The elements of the tree, each with its depth: "2 body". */
function outline(node: ParentNode, depth = 0): string[] {
  return node.children
    .filter(isElement)
    .flatMap((child) => [`${depth} ${child.name}`, ...outline(child, depth + 1)]);
}

const empty = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;

/** The same, read from the tags alone. */
function outlineOfTags(html: string): string[] {
  const open: string[] = [];
  const found: string[] = [];
  for (const [tag, end, name = ''] of html.matchAll(/<(\/?)([a-z][\w:-]*)(?:"[^"]*"|[^">])*>/gi))
    if (end) assert.equal(open.pop(), name, `</${name}> closes another element`);
    else {
      found.push(`${open.length} ${name}`);
      if (!empty.test(name) && !tag.endsWith('/>')) open.push(name);
    }
  return found;
}

// A list inside a paragraph, for example: the browser ends the paragraph first, and an island would
// then find other elements than the ones it wrote.
onEveryPage('a browser builds the elements that the tags name', (page) => {
  const [tree, tags] = [outline(page.document), outlineOfTags(page.html)];
  const at = tags.findIndex((element, index) => element !== tree[index]);
  assert.equal(at, -1, `after ${tags.slice(Math.max(0, at - 3), at).join(', ')}: ${tags[at]}`);
  assert.equal(tree.length, tags.length);
});

onEveryPage('an island is drawn the same from the JSON beside it', (page) => {
  page.none('[data-island] [data-island]', 'an island in an island');
  for (const host of page.all('[data-island]')) {
    const name = host.attribs['data-island'] ?? '';
    const script = host.next as Element;
    assert.equal(script.attribs['type'], 'application/json', name);
    const props = JSON.parse(textOfScript(script)) as object;
    const { startTag, endTag } = host.sourceCodeLocation ?? {};
    const written = page.html.slice(startTag?.endOffset, endTag?.startOffset);
    assert.equal(site.pages.drawIsland(name, props), written, name);
  }
});

const textOfScript = (script: Element) =>
  script.children.map((child) => (child.type === 'text' ? child.data : '')).join('');

// ---------- Links ----------

interface Target {
  status: number;
  type: string;
  ids: Set<string>;
  /** Whether the page says that it cannot use a value in the address. */
  complains: boolean;
}

const targets = new Map<string, Promise<Target>>();
function target(address: string) {
  let known = targets.get(address);
  if (!known) {
    known = site.fetch(address, { headers: { accept: 'text/html' } }).then(async (response) => {
      const type = response.headers.get('content-type') ?? '';
      const body = await response.text();
      const ids = [...body.matchAll(/\sid="([^"]*)"/g)].map(([, id = '']) => id);
      const complains = body.includes('data-notice-about');
      return { status: response.status, type, ids: new Set(ids), complains };
    });
    targets.set(address, known);
  }
  return known;
}

/** The names after a "?" that hold the ids of records, such as "/map asset", with these ids. */
function idsInQueries({ data }: Site): Map<string, Set<string>> {
  const known = new Map<string, Set<string>>();
  for (const page of pageNames)
    for (const kind of kindsOn(page)) {
      // The explorer also shows the measures that are worked out from two series.
      const records = kind === 'series' ? listMeasures(data) : data[kind];
      for (const { id } of records) {
        const { pathname, searchParams } = new URL(linkAddress(`${page}/${id}`), origin);
        for (const [name, value] of searchParams) {
          const key = `${pathname} ${name}`;
          known.set(key, (known.get(key) ?? new Set()).add(value));
        }
      }
    }
  return known;
}

test('every link inside the site leads to a page, a file or a place that exists', async () => {
  const idsIn = idsInQueries(site);
  assert.ok(idsIn.size > 1);
  const problems = new Set<string>();
  const checked = new Set<string>();
  for (const [address, page] of opened)
    for (const link of page.all('a[href], form[action]')) {
      const url = new URL(link.attribs['href'] ?? link.attribs['action'] ?? '', origin + address);
      if (url.origin !== origin || checked.has(url.href)) continue;
      checked.add(url.href);
      const { status, ids, complains } = await target(url.pathname + url.search);
      const id = decodeURIComponent(url.hash.slice(1));
      for (const [name, value] of url.searchParams) {
        const ids = idsIn.get(`${url.pathname} ${name}`);
        // The explorer without a measure has "?s=none".
        if (ids && value !== 'none' && !value.split(',').every((own) => ids.has(own)))
          problems.add(`${address}: ${url.href} names no record`);
      }
      if (status !== 200) problems.add(`${address}: ${url.href} gives HTTP ${status}`);
      // "#main" leads to the part of the page after the header.
      else if (id && !ids.has(id)) problems.add(`${address}: ${url.href} has no such place`);
      else if (complains && url.search)
        problems.add(`${address}: ${url.href} has a value that is refused`);
    }
  assert.deepEqual([...problems], []);
});

test('every page that a link can name is built', () => {
  const missing = pageNames.filter((name) => {
    const link = kindsOn(name).length ? `${name}/x` : name;
    return !site.pages.findPage(linkAddress(link).replace(/[?#].*/, ''));
  });
  assert.deepEqual(missing, []);
});

test('what the search finds has an address that exists, with its place on the page', async () => {
  const problems: string[] = [];
  const entries = site.pages.listEntries(site.data);
  assert.ok(entries.length);
  for (const { kind, name, to, query } of entries) {
    const url = new URL(linkAddress(to, query), origin);
    const { status, ids } = await target(url.pathname + url.search);
    const id = url.hash.slice(1);
    if (status !== 200 || (id && !ids.has(id)))
      problems.push(`${kind} "${name}": ${url.pathname}${url.search}${url.hash}`);
  }
  assert.deepEqual(problems, []);
});

export type { Site };
