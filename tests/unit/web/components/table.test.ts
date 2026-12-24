import assert from 'node:assert/strict';
import test from 'node:test';
import { openSite } from '../site.ts';

test('a table in parts names each part for the rows below it, and links can lead there', async () => {
  const page = await (await openSite({ extraPages: 'tests/fixtures/pages' })).open('/gallery');
  const parts = page.all('.table tbody.table-part');
  assert.ok(parts.length > 1);
  for (const part of parts) {
    assert.ok(part.attribs['id']);
    const [first, ...rows] = page.all('tr', part);
    assert.ok(first && rows.length);
    const title = page.one('th[scope="rowgroup"]', first);
    const columns = page.all('thead th', part.parentNode ?? undefined).length;
    assert.equal(title.attribs['colspan'], String(columns));
    // On phones the elements of a table lose their roles, so each has its own.
    assert.equal(title.attribs['role'], 'rowheader');
    assert.equal(part.attribs['role'], 'rowgroup');
    for (const row of rows) {
      assert.equal(page.all('th[scope="row"]', row).length, 1);
      assert.equal(page.all('th, td', row).length, columns);
    }
  }
});
