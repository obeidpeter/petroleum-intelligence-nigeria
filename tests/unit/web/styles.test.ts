// Rules for the styles that a browser would only punish by looking wrong.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import test from 'node:test';
import { listStyles, root } from '../../../scripts/lib/bundle.ts';

const { shared, pages } = await listStyles('tests/fixtures/pages');
const files = await Promise.all(
  [...shared, ...Object.values(pages).flat()].map(async (path) => ({
    path,
    name: basename(path, '.css'),
    css: (await readFile(join(root, path), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, ''),
  })),
);
const own = files.filter(({ path }) => !path.startsWith('src/web/styles/'));

/** The selector lists of a file, without the at-rules round them. */
const selectorLists = (css: string): string[] =>
  [...css.matchAll(/([^{};]+)\{/g)]
    .map(([, text = '']) => text.trim())
    .filter((text) => !text.startsWith('@') && !/^(from|to|[\d.]+%)/.test(text));

/** Splits at the commas that do not stand inside :is(), :not() or :where(). */
const selectorsOf = (list: string): string[] =>
  list.split(/,(?![^(]*\))/).map((selector) => selector.trim());

test('every rule is about the component or the page that the file is named after', () => {
  assert.ok(own.length > 30);
  for (const { path, name, css } of own)
    for (const selector of selectorLists(css).flatMap(selectorsOf)) {
      const classes = [...selector.matchAll(/\.([a-z][\w-]*)/g)].map(([, found = '']) => found);
      assert.ok(
        classes.some((found) => found === name || found.startsWith(`${name}-`)),
        `${path}: ${selector}`,
      );
    }
});

test('a selector that an old browser does not know stands alone', () => {
  // A browser drops the whole rule when it does not know one selector of its list.
  for (const { path, css } of files)
    for (const list of selectorLists(css))
      if (/:has\(|::details-content/.test(list))
        assert.equal(selectorsOf(list).length, 1, `${path}: ${list}`);
});

test('a unit that an old browser does not know has a fallback', () => {
  for (const { path, css } of files)
    assert.doesNotMatch(withoutSupports(css), /\d(dvh|svh|lvh|dvw|cqw|cqi)\b/, path);
});

/** Leaves out the blocks that a browser only reads when it knows what they need. */
function withoutSupports(css: string): string {
  const start = css.indexOf('@supports');
  if (start < 0) return css;
  let depth = 0;
  let end = css.indexOf('{', start);
  do {
    if (css[end] === '{') depth++;
    if (css[end] === '}') depth--;
    end++;
  } while (depth > 0 && end < css.length);
  return css.slice(0, start) + withoutSupports(css.slice(end));
}

test('the layout follows the text size of the reader', () => {
  for (const { path, css } of files) assert.doesNotMatch(css, /@media[^{]*width: [\d.]+px/, path);
});

test('every colour and size has its name in tokens.css', () => {
  const [tokens] = files;
  assert.ok(tokens?.name === 'tokens');
  const known = new Set([...tokens.css.matchAll(/(--[\w-]+):/g)].map(([, token]) => token));
  for (const { path, css } of files.slice(1)) {
    const defined = new Set([...css.matchAll(/(--[\w-]+):/g)].map(([, token]) => token));
    for (const [, token] of css.matchAll(/var\((--[\w-]+)/g))
      assert.ok(known.has(token) || defined.has(token), `${path}: ${token}`);
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b(?=[^{}]*[;}])|\brgba?\(|\bhsla?\(/i, path);
  }
});
