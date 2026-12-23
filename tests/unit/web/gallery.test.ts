// The sheet with every component in every state, as text. tests/e2e/gallery.spec.ts opens it.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { galleryStyles, renderGallery } from '../../../scripts/lib/gallery.ts';

const html = await renderGallery();
const styles = await galleryStyles();
const text = html
  .replace(/<[^>]*>/g, '\n')
  .replaceAll('&amp;', '&')
  .replaceAll('&quot;', '"');

/** The values of an attribute, each split at its spaces. */
const valuesOf = (attribute: string): string[] =>
  [...html.matchAll(new RegExp(`\\s${attribute}="([^"]*)"`, 'g'))].flatMap(([, value = '']) =>
    value.split(/\s+/).filter(Boolean),
  );

test('no example shows a value that is not there', () => {
  assert.ok(text.length > 5000);
  assert.doesNotMatch(html, /undefined|\bNaN\b|\[object |Infinity|Invalid Date/);
  assert.doesNotMatch(text, /\bnull\b|\btrue\b|\bfalse\b/);
});

test('the content rules hold for the words in the components', () => {
  // No em dash, no exclamation mark, no hyphen in place of a minus.
  assert.doesNotMatch(text, /\u2014|!|(^|\s)-\d/m);
});

test('every id is there once, and everything that names an id finds it', () => {
  const ids = valuesOf('id');
  assert.equal(new Set(ids).size, ids.length, 'an id is there twice');
  for (const attribute of ['for', 'aria-labelledby', 'aria-describedby', 'aria-controls'])
    for (const id of valuesOf(attribute)) assert.ok(ids.includes(id), `${attribute}="${id}"`);
  for (const id of valuesOf('data-copy').filter((value) => value.startsWith('#')))
    assert.ok(ids.includes(id.slice(1)), id);
});

test('nothing needs a style attribute, which the security policy refuses', () => {
  assert.deepEqual(valuesOf('style'), []);
  assert.doesNotMatch(html, /\son[a-z]+="/);
});

test('every component has its styles in use, and every class in use has a style', async () => {
  const css = (
    await Promise.all(
      [...styles, 'src/web/gallery/gallery.css'].map((path) => readFile(join(root, path), 'utf8')),
    )
  ).join('\n');
  const used = new Set(valuesOf('class'));
  const styled = new Set([...css.matchAll(/\.([a-z][\w-]*)/g)].map(([, name = '']) => name));
  assert.deepEqual(
    [...used].filter((name) => !styled.has(name)),
    [],
    'classes without a style',
  );
  for (const path of styles.filter((file) => file.includes('/components/'))) {
    const name = path.split('/').at(-2) ?? '';
    assert.ok(
      [...used].some((found) => found === name || found.startsWith(`${name}-`)),
      `${name} is not in the gallery`,
    );
  }
});

test('each file of examples stands beside its component', async () => {
  for (const folder of await readdir(join(root, 'src/web/components'))) {
    const files = await readdir(join(root, 'src/web/components', folder));
    for (const file of files.filter((name) => name.endsWith('.gallery.tsx')))
      assert.ok(files.includes(file.replace('.gallery.tsx', '.tsx')), `${folder}/${file}`);
  }
});
