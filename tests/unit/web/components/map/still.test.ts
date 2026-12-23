// The maps that the worker writes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isIn } from '../../../../../src/shared/geometry.ts';
import {
  recordMap,
  startMap,
  stateBox,
  stateMap,
  stillMap,
} from '../../../../../src/web/components/map/maps.ts';
import type { Arrangement } from '../../../../../src/web/components/map/still.ts';
import { viewBox } from '../../../../../src/web/components/map/view.ts';
import { openSite } from '../../site.ts';
import { content, site } from './content.ts';

const countIn = ({ marks, rings, chosen }: Arrangement) =>
  marks.length +
  rings.reduce((sum, { parts }) => sum + parts.reduce((all, [, count]) => all + count, 0), 0) +
  (chosen ? 1 : 0);
const inBox = (name: 'nigeria' | 'delta' | 'coast') =>
  content.places.filter(({ x, y }) => isIn(viewBox(name), [x, y])).length;

test('a picture has a mark for every facility in it, on a phone and on a wide screen', () => {
  const country = stillMap(site, { label: 'Country', show: 'nigeria' });
  assert.ok(country.wide);
  for (const arranged of [country.small, country.wide]) {
    assert.ok(countIn(arranged) >= inBox('nigeria'));
    assert.ok(countIn(arranged) <= content.places.length);
    for (const [form, x, y] of arranged.marks) {
      assert.ok(country.forms[form]);
      assert.ok(x > 0 && x < 100 && y > 0 && y < 100);
    }
  }
});

test('a picture is made once and small enough for a page', async () => {
  const options = { label: 'Country', show: 'nigeria', frame: 'delta' } as const;
  assert.equal(stillMap(site, options), stillMap(site, { ...options }));
  const page = await (await openSite({ extraPages: 'tests/fixtures/pages' })).open('/gallery');
  const pictures = page.all('.map-view-pair .map-view-picture').map((svg) => {
    const { startOffset = 0, endOffset = 0 } = svg.sourceCodeLocation ?? {};
    return Buffer.byteLength(page.html.slice(startOffset, endOffset));
  });
  assert.ok(pictures.length > 1);
  for (const size of pictures) assert.ok(size < 36_000, `${size} bytes`);
});

test('the worker keeps the pictures that are asked for most, and not all of them', () => {
  const of = (label: string) => stillMap(site, { label, show: 'delta' });
  const usual = of('Usual');
  const once = of('Once');
  for (let index = 0; index < 120; index++) {
    of(`Another ${index}`);
    assert.equal(of('Usual'), usual);
  }
  assert.notEqual(of('Once'), once);
});

test('a phone can show another part on the same ground', () => {
  const still = startMap(site, { label: 'Map', show: 'nigeria', onPhone: 'coast' });
  assert.ok(still.phone && still.wide);
  assert.ok(still.phone.ratio > still.ratio);
  assert.ok(countIn(still.small) >= inBox('coast'));
  assert.equal(still.edge, undefined);
});

test('every state and every record has a map', () => {
  for (const { id, name } of site.states) {
    const map = stateMap(site, id);
    const own = site.assets.filter(({ states }) => states.includes(id));
    assert.match(map.still.label, new RegExp(name));
    assert.ok(countIn(map.still.small) <= own.length);
    assert.equal(map.nothing === undefined, own.length > 0, name);
    assert.ok(JSON.stringify(map).length < 20_000, name);
  }
  for (const { id } of site.assets) {
    const map = recordMap(site, id);
    assert.equal(countIn(map.still.small), 1, id);
    assert.ok(map.still.small.chosen, id);
    assert.ok(JSON.stringify(map).length < 12_000, id);
  }
  assert.throws(() => stateBox(site, 'atlantis'), /There is no state "atlantis" on the map/);
  assert.throws(() => stateMap(site, 'atlantis'), /There is no state "atlantis" on the map/);
  assert.throws(() => recordMap(site, 'atlantis'), /There is no record "atlantis" on the map/);
});
