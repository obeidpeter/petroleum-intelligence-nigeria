import assert from 'node:assert/strict';
import test from 'node:test';
import { describeStatus } from '../../../../src/web/components/layer-shape/shapes.ts';
import { openSite } from '../site.ts';

test('a status has the day for which a source reported it', () => {
  assert.equal(describeStatus('planned', '2025-03-09'), 'Planned, as of 9 March 2025');
  assert.equal(describeStatus('not-stated'), 'Status not stated');
});

test('the facts of a record say what is missing, and what that means', async () => {
  const page = await (await openSite({ extraPages: 'tests/fixtures/pages' })).open('/gallery');
  const text = (name: string) => {
    const example = page
      .all('.gallery-example')
      .find((item) => page.text(page.one('.gallery-name', item)) === name);
    assert.ok(example, name);
    return page.text(example);
  };
  const bare = text('Without a status or an operator');
  assert.match(bare, /No clear status in the sources\. That does not mean closed\./);
  assert.match(bare, /Operator ?Not stated in the sources/);
  assert.doesNotMatch(bare, /Capacity|Owner/);
  assert.match(text('Beside a map, with a capacity'), /Capacity.* As of \d.* Source: /);
  // Before the rest is there, nothing says that a source is missing.
  assert.doesNotMatch(text('While the rest of the record is loading'), /What supports it/);
});
