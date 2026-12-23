import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { atlas, geographic } from '../../../src/assistant/intents/atlas/index.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';

const data = siteData(await loadData(fileURLToPath(new URL('../../../data', import.meta.url))));
const ctx = (q: string) => ({ data, q: q.toLowerCase(), now: data.site.checkedOn });
const ask = (q: string) => {
  const answer = atlas(ctx(q));
  assert.ok(answer, q);
  return answer;
};

test('an asset link opens its record and includes the sources for the whole profile', () => {
  const answer = ask('Please locate Obiafu—Obrikom—Oben on the atlas.');
  assert.equal(answer.links[0]?.href, '#atlas/ob3');
  const asset = data.assets.find((a) => a.id === 'ob3')!;
  const ids = answer.citations.map((c) => c.id);
  for (const row of asset.evidence) assert.ok(ids.includes(row.source));
  assert.ok(answer.blocks.some((b) => b.type === 'text' && b.text === asset.precisionNote));
});

test('an unknown facility does not fall through to a better known one nearby', () => {
  const answer = ask('Where is Moonbeam refinery in Lagos?');
  assert.equal(answer.kind, 'not_covered');
  assert.ok(!answer.query.entities.includes('dangote'));
  assert.equal(answer.citations.length, 0);
});

test('state names and zones filter the asset layer, regardless of display coordinates', () => {
  const answer = ask('Show pipelines in the south-south zone');
  assert.ok(answer.query.entities.includes('ob3'));
  assert.ok(!answer.query.entities.includes('akk'));
  assert.ok(!answer.query.entities.includes('anoh'));
  assert.equal(
    ask('Which pipelines are mapped in the Federal Capital Territory?').query.entities.includes(
      'akk',
    ),
    true,
  );
  assert.equal(ask('Any offshore fields in Delta State?').query.entities.includes('bonga'), false);
});

test('documentation of a project cannot prove operating conditions or accurate distances', () => {
  for (const q of [
    'Give GPS coordinates for Bonga',
    'Is AHL operating today?',
    'What is the pressure on the AKK pipeline?',
    'How many barrels does the Lekki refinery process per day?',
  ]) {
    const a = ask(q);
    assert.equal(a.kind, 'not_covered', q);
    assert.ok(a.citations.length > 0);
    assert.ok(a.blocks.every((b) => b.type === 'text'));
  }
});

test('reporting concentration requires more than a sample of locations', () => {
  const answer = ask('Where is gas processing infrastructure concentrated?');
  assert.equal(answer.links[0]?.href, '#atlas/processing');
  assert.ok(answer.blocks.some((b) => b.type === 'text' && b.text.includes('cannot establish')));
  assert.deepEqual(
    answer.query.entities,
    data.assets.filter((a) => a.layer === 'processing').map((a) => a.id),
  );
});

test('terms used in analysis do not silently become geographic filters', () => {
  for (const q of [
    'What is the delta between the months?',
    'Has crude hit a plateau?',
    'State the lowest oil figures',
    'Bonny Light prices',
    'Do spills pollute rivers?',
  ])
    assert.equal(geographic(ctx(q)), false, q);
  for (const q of [
    'What did Plateau State produce?',
    'Crude sales in Yenagoa',
    'Gas production in the Niger Delta',
    'Oil in Akwa-Ibom',
  ])
    assert.equal(geographic(ctx(q)), true, q);
});
