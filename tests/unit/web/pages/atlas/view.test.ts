import assert from 'node:assert/strict';
import test from 'node:test';
import type { Asset } from '../../../../../src/shared/types.ts';
import {
  atlasView,
  changeZoom,
  matchingAssets,
  openView,
} from '../../../../../src/web/pages/atlas/view.ts';
import { makeData } from '../../../../fixtures/dataset.ts';

const [alpha] = makeData().dataset.gis.assets as [Asset];
const beta: Asset = {
  ...alpha,
  id: 'beta',
  name: 'Beta field',
  layer: 'field',
  sector: 'Upstream',
  geography: 'Offshore',
  states: ['Delta'],
};
const assets = [alpha, beta];
const initial = atlasView.current;
/** A view with every choice changed. */
const changed = {
  layers: new Set(['field']),
  query: 'beta',
  sector: 'Upstream',
  asset: 'beta',
  zoom: 1.7,
  listOnly: true,
};

test('without a detail the atlas opens as it was left', () => {
  assert.equal(openView(changed, undefined, assets), changed);
  assert.equal(openView(changed, '', assets), changed);
});

test('an asset address selects the asset and makes sure that it is shown', () => {
  const view = openView(changed, 'alpha', assets);
  assert.deepEqual(view, {
    ...changed,
    layers: new Set(['field', 'terminal']),
    query: '',
    sector: initial.sector,
    asset: 'alpha',
  });
  assert.ok(matchingAssets(assets, view).includes(alpha));
});

test('a layer address shows that layer, and "gas" shows two', () => {
  const layers = (detail: string) => [...openView(changed, detail, assets).layers];
  assert.deepEqual(layers('terminal'), ['terminal']);
  assert.deepEqual(layers('gas'), ['processing', 'pipeline']);
  for (const unknown of ['nothing-here', 'constructor'])
    assert.deepEqual(layers(unknown), [...initial.layers]);
  assert.equal(openView(changed, 'terminal', assets).asset, '');
});

test('"all" clears the filters and the zoom and keeps the list setting', () => {
  assert.deepEqual(openView(changed, 'all', assets), { ...initial, listOnly: true });
});

test('assets are filtered by layer, sector and text', () => {
  const names = (changes: Partial<typeof initial>) =>
    matchingAssets(assets, { ...initial, ...changes }).map((asset) => asset.id);
  assert.deepEqual(names({}), ['alpha', 'beta']);
  assert.deepEqual(names({ layers: new Set(['field']) }), ['beta']);
  assert.deepEqual(names({ layers: new Set() }), []);
  assert.deepEqual(names({ sector: 'Downstream' }), ['alpha']);
  for (const query of ['ALPHA', ' rivers ', 'downstream'])
    assert.deepEqual(names({ query }), ['alpha']);
  assert.deepEqual(names({ query: 'offshore delta' }), []);
});

test('the zoom moves in steps between its limits', () => {
  const steps = [1];
  while (steps.length < 6) steps.push(changeZoom(steps.at(-1) ?? 1, 'in'));
  assert.deepEqual(steps, [1, 1.35, 1.7, 2.05, 2.4, 2.4]);
  assert.equal(changeZoom(1.35, 'out'), 1);
  assert.equal(changeZoom(1, 'out'), 1);
});
