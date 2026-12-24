import assert from 'node:assert/strict';
import test from 'node:test';
import type { Block, Context, AskResponse } from '../../../../src/assistant/contract.ts';
import placesIntent from '../../../../src/assistant/intents/places/index.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { capacityText, statusText } from '../../../../src/shared/asset-words.ts';
import { largeContext, realContext } from '../../../fixtures/assistant.ts';
import * as fixtures from '../../../fixtures/places.ts';

const { assets, layers, states } = realContext.data;
type Asset = (typeof assets)[number];

/** Asks this intent alone. The whole assistant is checked by the golden questions. */
const ask = (question: string, context: Context = realContext) =>
  trace(question, context, { intents: { places: placesIntent } }).response;

const textOf = (block: Block): string =>
  block.type === 'list'
    ? `${block.label}: ${block.items.map(({ text }) => text).join(' | ')}`
    : block.type === 'text'
      ? `${block.label}: ${block.text}`
      : block.type === 'stat'
        ? `${block.label}: ${block.value} ${block.unit}`
        : '';
/** Everything that a visitor can read in a reply, without its sources and links. */
const wholeOf = ({ title, interpretation, blocks }: AskResponse) =>
  [title, interpretation, ...blocks.map(textOf)].join('\n');
/** The map records of a reply, in the order of their ids. */
const recordsOf = ({ query }: AskResponse) =>
  query.entities.flatMap((name) => (name.startsWith('asset/') ? name.slice(6) : [])).sort();
const idsOf = (own: readonly Asset[]) => own.map(({ id }) => id).sort();
const has = (text: string, part: string) => text.toLowerCase().includes(part.toLowerCase());

for (const [group, lines] of Object.entries(fixtures))
  test(`${group}: the answers worked out by hand`, () => {
    for (const line of lines.trim().split('\n')) {
      const [question = '', expected = ''] = line.split(' -> ');
      const [names = '', title = '', words = ''] = expected.split('|').map((part) => part.trim());
      const response = ask(question);
      const named = names.split(' ').filter(Boolean);
      if (named.includes('none')) {
        assert.notEqual(response.kind, 'answer', question);
        continue;
      }
      assert.equal(response.kind, named.includes('refused') ? 'not_covered' : 'answer', question);
      const [first] = assets.filter(({ id }) => named.includes(id));
      const fill = (text: string) =>
        text.replace('{capacity}', first?.capacity ? capacityText(first.capacity) : '');
      for (const name of named.filter((one) => one !== 'refused')) {
        const id = name.replace(/^-/, '');
        const entity = id.includes('/') ? id : `asset/${id}`;
        assert.equal(
          response.query.entities.includes(entity),
          !name.startsWith('-'),
          `${question}: ${name}`,
        );
      }
      assert.ok(has(response.title, fill(title)), `${question}: ${response.title}`);
      for (const word of words.split(';'))
        assert.ok(has(wholeOf(response), fill(word.trim())), `${question}: no "${word}"`);
    }
  });

test('a list has every record of a kind in a state, and no other', () => {
  for (const { id, name } of states)
    for (const layer of layers) {
      const own = assets.filter((it) => it.layer === layer.id && it.states.includes(id));
      const response = ask(`Which ${layer.label} are in ${name}${id === 'fct' ? '' : ' State'}?`);
      assert.deepEqual(recordsOf(response), idsOf(own), response.title);
      assert.equal(response.kind, own.length ? 'answer' : 'not_covered', response.title);
      assert.ok(response.query.entities.includes(`state/${id}`), response.title);
      if (own.length > 1) assert.match(response.title, new RegExp(`^${own.length} `));
      // No list may look like all there is.
      assert.match(wholeOf(response), /a place that is missing from the map may still exist/i);
    }
});

test('a list by status counts those whose status no source gives', () => {
  for (const layer of layers) {
    const own = assets.filter((it) => it.layer === layer.id);
    const running = own.filter(({ status }) => status === 'operating');
    const unknown = own.filter(({ status }) => status === 'not-stated').length;
    const response = ask(`Which ${layer.label} are operating?`);
    assert.deepEqual(recordsOf(response), idsOf(running.length ? running : own), layer.id);
    assert.ok(response.title.startsWith(`${running.length || 'None'} of the ${own.length} `));
    assert.equal(
      /not stated for \d+/.exec(wholeOf(response))?.[0].slice(15),
      unknown ? `${unknown}` : undefined,
    );
  }
});

test('every record says where it is, in which state of repair and by whom it is run', () => {
  for (const asset of assets) {
    const place = ask(`Where is ${asset.name}?`);
    assert.ok(recordsOf(place).includes(asset.id), asset.name);
    assert.ok(place.title.includes(asset.geography), place.title);
    assert.ok(wholeOf(place).includes(asset.precisionNote), asset.name);

    const status = ask(`What is the status of ${asset.name}?`);
    assert.ok(has(status.title, statusText(asset)), status.title);
    if (asset.status === 'not-stated')
      assert.match(wholeOf(status), /does not mean closed/, asset.name);

    const operator = ask(`Who operates ${asset.name}?`);
    assert.ok(operator.title.includes(asset.operator ?? 'no operator named'), operator.title);
  }
});

test('every reply about a record has its whole description and all its sources', () => {
  for (const asset of assets) {
    const response = ask(`What is the status of ${asset.name}?`);
    assert.ok(wholeOf(response).includes(asset.description), asset.name);
    for (const { source, locator } of asset.evidence) {
      const cited = response.citations.find(({ id }) => id === source);
      assert.ok(cited, `${asset.name}: ${source}`);
      // Pages of one source are joined, so that each number stands somewhere in the place given.
      for (const number of locator?.match(/\d+/g) ?? [])
        assert.ok((cited.locators ?? []).join().includes(number), `${asset.name}: ${locator}`);
    }
  }
});

test('a capacity is the one of the record with whose figure it is, or none at all', () => {
  for (const asset of assets) {
    const response = ask(`What is the capacity of ${asset.name}?`);
    if (asset.capacity) {
      assert.ok(response.title.includes(capacityText(asset.capacity)), response.title);
      assert.match(wholeOf(response), /not what it produces or holds today/);
      if (asset.status === 'planned') assert.match(response.title, /, planned/);
    } else {
      assert.match(response.title, /no capacity on this map/, asset.name);
      if (recordsOf(response).length === 1) {
        assert.equal(response.kind, 'not_covered');
        assert.ok(!response.blocks.some(({ type }) => type === 'stat'));
      }
    }
  }
});

test('nobody gets coordinates, because no position is surveyed', () => {
  for (const { name, id, point, precisionNote } of assets) {
    const response = ask(`What are the exact coordinates of ${name}?`);
    assert.ok(recordsOf(response).includes(id), name);
    assert.equal(response.kind, 'not_covered', name);
    const whole = wholeOf(response).replaceAll(precisionNote, '');
    assert.match(whole, /good enough for navigation/);
    for (const number of point) assert.ok(!whole.includes(number.toFixed(2)), name);
  }
});

test('a largest one is named only where the capacities compare', () => {
  for (const { id, label } of layers) {
    const sized = assets.filter(({ layer, capacity }) => layer === id && capacity);
    const units = new Set(sized.map(({ capacity }) => capacity?.unit));
    const response = ask(`Which of the ${label} has the largest capacity?`);
    if (sized.length < 2 || units.size > 1) {
      assert.notEqual(response.kind, 'answer', label);
      continue;
    }
    const largest = Math.max(...sized.map(({ capacity }) => capacity?.value ?? 0));
    const best = sized.find(({ capacity }) => capacity?.value === largest);
    assert.ok(response.title.startsWith(`${best?.name} has the largest`), response.title);
    assert.ok(response.title.includes(`of the ${sized.length} `), response.title);
  }
});

test('a word of the question that no record has gives no list', () => {
  for (const question of [
    'gas plants for sale',
    'oil terminals with highest export',
    'facilities without an operator',
    'refineries built in Rivers',
    'refineries with a canteen',
  ])
    assert.equal(ask(question).kind, 'not_covered', question);
});

test('a first word of a company that is a common word is not read as its name', () => {
  // "All Grace Energy" runs one field.
  const all = ask('Which company runs all the fields?');
  assert.equal(recordsOf(all).length, assets.filter(({ layer }) => layer === 'field').length);
});

test('other data with other records gives replies as well', () => {
  for (const lines of Object.values(fixtures))
    for (const line of lines.trim().split('\n'))
      assert.doesNotThrow(() => ask(line.split(' -> ')[0] ?? '', largeContext), line);
});
