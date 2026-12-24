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
import { shapeState } from '../../../../../src/web/components/layer-shape/shapes.ts';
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

test('every single mark has the form that its record asks for', () => {
  const layerOf = new Map(site.layers.map((layer) => [layer.id, layer]));
  let singles = 0;
  for (const { id, layer, status, precision } of site.assets) {
    // The map of one record draws it by itself, whatever stands near it.
    const { small, forms } = recordMap(site, id);
    const [form = -1] = small.chosen ?? [];
    const { shape, group } = layerOf.get(layer) ?? {};
    const state =
      status === 'operating' ? 'running' : status === 'not-stated' ? 'unknown' : 'stopped';
    const drawn = forms[form];
    assert.deepEqual(
      [drawn?.shape, drawn?.group, drawn?.state ?? 'running', drawn?.approximate ?? false],
      [shape, group, state, precision === 'region'],
      id,
    );
    singles += 1;
  }
  assert.equal(singles, site.assets.length);
  // On a map with many, the marks that stand alone have forms that their records ask for.
  const wanted = new Set(
    site.assets.map(({ layer, status, precision }) =>
      [layerOf.get(layer)?.shape, shapeState(status), precision === 'region'].join(' '),
    ),
  );
  const forms = (['nigeria', 'delta'] as const).flatMap((show) => {
    const still = stillMap(site, { label: show, show });
    return still.small.marks.map(([form]) => still.forms[form]);
  });
  assert.ok(forms.length > 5);
  for (const form of forms) {
    const drawn = [form?.shape, form?.state, form?.approximate].join(' ');
    assert.ok(wanted.has(drawn), drawn);
  }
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

/** The outermost places of closed paths such as "M10 20l5 0 0-5z": left, top, right and bottom. */
function reachOf(paths: string): number[] {
  const [across, down]: [number[], number[]] = [[], []];
  for (const ring of paths.split('M').slice(1)) {
    const numbers = (ring.match(/-?\d+/g) ?? []).map(Number);
    let [x, y] = [0, 0];
    for (let index = 0; index < numbers.length; index += 2) {
      across.push((x += numbers[index] ?? 0));
      down.push((y += numbers[index + 1] ?? 0));
    }
  }
  return [Math.min(...across), Math.min(...down), Math.max(...across), Math.max(...down)];
}

test('the ground of a state goes on to the edge of its place, on a phone and on a wide screen', () => {
  for (const { id } of site.states) {
    const { ground, ratio } = stateMap(site, id).still;
    const [x, y, width, height] = ground.box;
    const [left = 0, top = 0, right = 0, bottom = 0] = reachOf(
      ground.country + ground.beyond + ground.sea.map(({ path }) => path).join(''),
    );
    // The place is as high as it is wide on a phone, and twice as wide at most elsewhere.
    const [above, beside] = [(width - height) / 2, (2 * height - width) / 2];
    assert.ok(y - top >= above && bottom - y - height >= above, `${id}, of the shape ${ratio}`);
    // Nigeria ends in the east and in the west, but not the land.
    assert.ok(x - left >= beside && right - x - width >= beside, `${id}, of the shape ${ratio}`);
  }
});

test('every state and every record has a map', () => {
  for (const { id, name } of site.states) {
    const map = stateMap(site, id);
    const own = site.assets.filter(({ states }) => states.includes(id));
    assert.match(map.still.label, new RegExp(name));
    assert.ok(countIn(map.still.small) <= own.length);
    assert.ok(JSON.stringify(map).length < 20_000, name);
  }
  for (const { id } of site.assets) {
    const map = recordMap(site, id);
    assert.equal(countIn(map.small), 1, id);
    assert.ok(map.small.chosen, id);
    assert.ok(JSON.stringify(map).length < 12_000, id);
  }
  assert.throws(() => stateBox(site, 'atlantis'), /There is no state "atlantis" on the map/);
  assert.throws(() => stateMap(site, 'atlantis'), /There is no state "atlantis" on the map/);
  assert.throws(() => recordMap(site, 'atlantis'), /There is no record "atlantis" on the map/);
});
