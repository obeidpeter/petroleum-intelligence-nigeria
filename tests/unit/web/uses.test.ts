import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { makeSite } from '../../../src/web/lib/site.ts';
import { termsOn, usesOf } from '../../../src/web/lib/uses.ts';

const site = makeSite(siteData(await loadData(join(root, 'data'))));

test('a page has the terms that name it as a use, and no others', () => {
  const pages = new Set<string>();
  for (const term of site.glossary)
    for (const { to } of usesOf(site, term).flatMap(({ uses }) => uses)) pages.add(to);
  assert.ok(pages.size > 1);
  for (const page of pages) {
    const expected = site.glossary.filter((term) =>
      usesOf(site, term).some(({ uses }) => uses.some(({ to }) => to === page)),
    );
    assert.deepEqual(
      termsOn(site, page).map(({ id }) => id),
      expected.map(({ id }) => id),
      page,
    );
  }
});

test('a page without terms has none', () => {
  assert.deepEqual(termsOn(site, 'business/no-such-business'), []);
});
