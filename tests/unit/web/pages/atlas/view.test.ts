import assert from 'node:assert/strict';
import test from 'node:test';
import type { Asset } from '../../../../../src/shared/types.ts';
import {
  atlasView,
  changeZoom,
  matchingAssets,
  openView,
} from '../../../../../src/web/pages/atlas/view.ts';
import { makeDataset } from '../../../../fixtures/data.ts';

const { gis } = makeDataset();
const [alpha] = gis.assets as [Asset];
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
const layers = ['field', 'pipeline', 'processing', 'terminal'].map((id) => ({
  id,
  label: id,
  singular: id,
  colour: '#336699',
  shape: 'circle',
}));
const atlas = { assets, layers };
const initial = atlasView.current;
/** A view with every choice changed. */
const changed = {
  hiddenLayers: new Set(['pipeline', 'processing', 'terminal']),
  query: 'beta',
  sector: 'Upstream',
  asset: 'beta',
  zoom: 1.7,
  listOnly: true,
};

test('without a detail the atlas opens as it was left', () => {
  assert.equal(openView(changed, undefined, atlas), changed);
  assert.equal(openView(changed, '', atlas), changed);
});

test('an asset address selects the asset and makes sure that it is shown', () => {
  const view = openView(changed, 'alpha', atlas);
  assert.deepEqual(view, {
    ...changed,
    hiddenLayers: new Set(['pipeline', 'processing']),
    query: '',
    sector: initial.sector,
    asset: 'alpha',
  });
  assert.ok(matchingAssets(assets, view).includes(alpha));
});

test('a layer address shows that layer, and "gas" shows two', () => {
  const hidden = (detail: string) => [...openView(changed, detail, atlas).hiddenLayers];
  assert.deepEqual(hidden('terminal'), ['field', 'pipeline', 'processing']);
  assert.deepEqual(hidden('gas'), ['field', 'terminal']);
  for (const unknown of ['nothing-here', 'constructor']) assert.deepEqual(hidden(unknown), []);
  assert.equal(openView(changed, 'terminal', atlas).asset, '');
});

test('"all" clears the filters and the zoom and keeps the list setting', () => {
  assert.deepEqual(openView(changed, 'all', atlas), { ...initial, listOnly: true });
});

test('assets are filtered by layer, sector and text', () => {
  const names = (changes: Partial<typeof initial>) =>
    matchingAssets(assets, { ...initial, ...changes }).map((asset) => asset.id);
  assert.deepEqual(names({}), ['alpha', 'beta']);
  assert.deepEqual(names({ hiddenLayers: new Set(['terminal']) }), ['beta']);
  assert.deepEqual(names({ hiddenLayers: new Set(['field', 'terminal']) }), []);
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
