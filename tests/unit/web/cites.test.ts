import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { citedSource, listedSource } from '../../../src/web/lib/cites.ts';
import { makeSite } from '../../../src/web/lib/site.ts';

const site = makeSite(siteData(await loadData(join(root, 'data'))));

test('a source beside a sentence has its short name and the place in the document', () => {
  const { shortLabel, url, link } = site.get('sources', 'pia-2021');
  assert.deepEqual(citedSource(site, { source: 'pia-2021', locator: 'Section 318' }), {
    id: 'pia-2021',
    name: shortLabel,
    url,
    link: link.status,
    locator: 'Section 318',
  });
  assert.equal('locator' in citedSource(site, { source: 'pia-2021' }), false);
  assert.throws(() => citedSource(site, { source: 'no-such-source' }));
});

test('a source in a list has its full title, its publisher and a date that says what it is', () => {
  for (const { id, title, publisher, published } of site.sources) {
    const listed = listedSource(site, { source: id });
    assert.equal(listed.name, title);
    assert.equal(listed.publisher, publisher);
    assert.ok(listed.dated?.includes(published.replace(/\.$/, '')), id);
    // A number alone would not say what happened in that year.
    assert.doesNotMatch(listed.dated ?? '', /^\d{4}$/, id);
  }
});
