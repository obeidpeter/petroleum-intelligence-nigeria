import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { keepOut } from '../../../scripts/check-links.config.ts';
import { root } from '../../../scripts/lib/bundle.ts';
import { loadData } from '../../../src/data/load.ts';

test('a source is checked by hand exactly where automated tools are asked to stay out', async () => {
  const { sources } = await loadData(join(root, 'data'));
  const isClosed = (address: string) => {
    const { hostname, pathname } = new URL(address);
    return keepOut.some(
      ({ host, paths }) =>
        host.replace(/^www\./, '') === hostname.replace(/^www\./, '') &&
        (!paths || paths.some((path) => pathname.startsWith(path))),
    );
  };
  const byHand = sources.filter(({ link }) => link.status === 'by-hand');
  assert.ok(byHand.length);
  assert.deepEqual(
    byHand.map(({ id }) => id),
    sources.filter(({ url }) => isClosed(url)).map(({ id }) => id),
  );
});
