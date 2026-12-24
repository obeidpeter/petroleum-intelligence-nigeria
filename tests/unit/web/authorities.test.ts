import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { authorityOf } from '../../../src/web/lib/authorities.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { makeSite, type Site } from '../../../src/web/lib/site.ts';

const table = (authority: string) => ({ authority });
const term = (id: string, name: string, aliases: string[], category = 'institutions') => ({
  id,
  term: name,
  aliases,
  category,
});
const site = {
  fees: [table('Fuel Office (FO)'), table('Company Register (CR)'), table('A table without one')],
  glossary: [
    term('fuel-office', 'Fuel Office of the State', ['FO', 'Fuel agency']),
    term('field-council', 'Field Council', ['FC']),
    term('permit', 'Registration', ['CR', 'RP'], 'licensing'),
  ],
} as unknown as Site;

test('an authority has the full name of its fee table and the term that explains it', () => {
  assert.deepEqual(authorityOf(site, 'FO'), {
    name: 'FO',
    full: 'Fuel Office',
    to: 'glossary/fuel-office',
  });
});

test('one without fees has the name of its term', () => {
  assert.deepEqual(authorityOf(site, 'FC'), {
    name: 'FC',
    full: 'Field Council',
    to: 'glossary/field-council',
  });
});

test('a short name of something else is no authority', () => {
  assert.deepEqual(authorityOf(site, 'RP'), { name: 'RP' });
  assert.deepEqual(authorityOf(site, 'Fuel agency'), { name: 'Fuel agency' });
});

test('a name that no record explains stays as it is', () => {
  assert.deepEqual(authorityOf(site, 'FO and the depot'), { name: 'FO and the depot' });
});

test('every authority that sets a fee is known by its short name', async () => {
  const real = makeSite(siteData(await loadData(join(root, 'data'))));
  for (const { authority } of real.fees) {
    const [, full, name = ''] = /^(.+) \((.+)\)$/.exec(authority) ?? [];
    assert.equal(authorityOf(real, name).full, full, authority);
  }
});
