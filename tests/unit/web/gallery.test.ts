// The sheet with every component in every state, as text. every-address.test.ts checks it like any
// other page, and the browser tests open it.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { listStyles, root } from '../../../scripts/lib/bundle.ts';
import { openSite } from './site.ts';

const extraPages = 'tests/fixtures/pages';
const site = await openSite({ extraPages });
const page = await site.open('/gallery');
const styles = await listStyles(extraPages);

test('the content rules hold for the words in the components', () => {
  const text = page
    .all('main *')
    .flatMap(({ children }) => children.flatMap((child) => ('data' in child ? child.data : [])))
    .join('\n');
  assert.ok(text.length > 5000);
  // No em dash, no exclamation mark, no hyphen in place of a minus.
  assert.doesNotMatch(text, /\u2014|!|(^|\s)-\d/m);
  assert.doesNotMatch(text, /\bnull\b|\btrue\b|\bfalse\b|Invalid Date/);
});

/** Drawn by a script only: src/web/client/islands.ts. The page /workshop has islands. */
const withoutExamples = new Set(['island']);

test('every component has its styles in use, and every class in use has a style', async () => {
  const css = (await Promise.all(styles.map((path) => readFile(join(root, path), 'utf8')))).join(
    '\n',
  );
  const used = page.all('[class]').flatMap(({ attribs }) => attribs['class']?.split(/\s+/) ?? []);
  const styled = new Set([...css.matchAll(/\.([a-z][\w-]*)/g)].map(([, name = '']) => name));
  assert.deepEqual([...new Set(used.filter((name) => name && !styled.has(name)))], []);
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

test('each file of examples stands beside its component', async () => {
  for (const folder of await readdir(join(root, 'src/web/components'))) {
    const files = await readdir(join(root, 'src/web/components', folder));
    for (const file of files.filter((name) => name.endsWith('.gallery.tsx')))
      assert.ok(files.includes(file.replace('.gallery.tsx', '.tsx')), `${folder}/${file}`);
  }
});
