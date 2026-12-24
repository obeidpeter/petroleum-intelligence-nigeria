// The sheet with every component in every state, as text. every-address.test.ts checks it like any
// other page, and the browser tests open it.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { listStyles, root } from '../../../scripts/lib/bundle.ts';
import { openSite } from './site.ts';

const extraPages = 'tests/fixtures/pages';
const site = await openSite({ extraPages });
const page = await site.open('/gallery');
const { shared: styles } = await listStyles();

test('the content rules hold for the words in the components', () => {
  const text = page
    .all('main *:not(script)')
    .flatMap(({ children }) => children.flatMap((child) => ('data' in child ? child.data : [])))
    .join('\n');
  assert.ok(text.length > 5000);
  // No em dash, no exclamation mark, no hyphen in place of a minus.
  assert.doesNotMatch(text, /\u2014|!|(^|\s)-\d/m);
  assert.doesNotMatch(text, /\bnull\b|\btrue\b|\bfalse\b|Invalid Date/);
});

/** Drawn by a script only: src/web/client/islands.ts. The page /workshop has islands. */
const withoutExamples = new Set(['island']);

test('every component has its styles in use', async () => {
  const used = page.all('[class]').flatMap(({ attribs }) => attribs['class']?.split(/\s+/) ?? []);
  for (const path of styles.filter((file) => file.includes('/components/'))) {
    const name = path.split('/').at(-2) ?? '';
    if (withoutExamples.has(name)) continue;
    assert.ok(
      used.some((found) => found === name || found.startsWith(`${name}-`)),
      `${name} is not in the gallery`,
    );
  }
});

test('a link can lead to one entry of a list of dates', () => {
  const entries = page.all('.dated-list > li');
  assert.ok(entries.length > 3);
  for (const { attribs } of entries) assert.ok(attribs['id']);
});

test('a link can lead to one cost, and only in a table that says so', () => {
  const tables = page.all('.cost-table').map((table) => page.all('tbody tr:has(> td)', table));
  const withId = (rows: (typeof tables)[number]) => rows.filter(({ attribs }) => attribs['id']);
  const linked = tables.filter((rows) => withId(rows).length > 0);
  assert.ok(linked.length > 0 && linked.length < tables.length);
  for (const row of linked.flat())
    assert.equal(page.all(`a[href="#${row.attribs['id']}"]`, row).length, 1);
});

test('a link to a file with one date says which date it is', () => {
  const [link] = page.all('.dated-list-file a');
  assert.ok(link);
  assert.match(link.attribs['href'] ?? '', /^\/data\/v1\/calendar\/.+\.ics$/);
  assert.ok('download' in link.attribs);
  // What a screen reader hears starts with the words that are seen.
  const label = link.attribs['aria-label'] ?? '';
  assert.ok(label.startsWith(`${page.text(link)}: `), label);
});

test('the pages before and after say which way they lead, and a missing one leaves no gap', () => {
  const [middle, first, last] = page
    .all('nav.pager')
    .map((pager) => page.all('a', pager).map((link) => page.text(link).split(': ')[0]));
  assert.deepEqual([middle, first, last], [['Before', 'Next'], ['Next'], ['Before']]);
});

test('a list by group has a title for each group and marks only the open page', () => {
  for (const list of page.all('.grouped-list')) {
    assert.equal(page.all('[aria-current="page"]', list).length, 1);
    for (const group of page.all('.grouped-list-group', list)) {
      const names = page.one('ul', group);
      assert.equal(names.attribs['aria-labelledby'], page.one('h3', group).attribs['id']);
      assert.ok(page.all('a', names).length > 0);
    }
  }
});

test('a head that shows something else than its words keeps them for a screen reader', () => {
  const [head] = page.all('.table:has(.months) th:has(> .year-scale)');
  assert.ok(head);
  assert.equal(page.text(page.one('.sr', head)), 'Months on record');
  assert.equal(page.one('.year-scale', head).attribs['aria-hidden'], 'true');
});

test('a strip has a line for each run of reported months, and its label says the others', () => {
  // The fourth strip was made for the sheet: 20 months, and then one of each other status.
  const strip = page.all('.gallery-strips .months')[3];
  assert.ok(strip);
  const runs = page.all('.months-run', strip).map(({ attribs }) => attribs['d']);
  assert.deepEqual(runs, ['M1 8H159']);
  // An outline for each of the four, and a stroke through the block of a month without a figure.
  assert.equal(page.all('.months-open', strip).length, 5);
  assert.match(
    strip.attribs['aria-label'] ?? '',
    /^January 2024 to December 2025\. Revised: September 2025\. No usable figure: October 2025\./,
  );
  const empty = page.all('.gallery-strips .months')[4];
  assert.equal(empty?.attribs['aria-label'], 'No month is on record');
});

test('many files of a publisher are folded after the newest ones, and none is left out', () => {
  const [folded] = page.all('.publisher-files-earlier');
  assert.ok(folded);
  const hidden = page.all('tbody tr', folded).length;
  assert.match(page.text(page.one('summary', folded)), /^\S+ earlier files?$/);
  const dated = site.data.releases.filter(({ publisherDate }) => publisherDate).length;
  assert.equal(hidden, dated - 6);
});

test('the note on the law names who decides and the day of the review', () => {
  const [full, none] = page.all('.legal-note').map((note) => page.text(note));
  assert.match(full ?? '', /^General information, not legal advice\. .+Who decides: .+Reviewed \d/);
  assert.doesNotMatch(none ?? '', /Who decides/);
});

test('each file of examples stands beside its component', async () => {
  for (const folder of await readdir(join(root, 'src/web/components'))) {
    const files = await readdir(join(root, 'src/web/components', folder));
    for (const file of files.filter((name) => name.endsWith('.gallery.tsx')))
      assert.ok(files.includes(file.replace('.gallery.tsx', '.tsx')), `${folder}/${file}`);
  }
});
