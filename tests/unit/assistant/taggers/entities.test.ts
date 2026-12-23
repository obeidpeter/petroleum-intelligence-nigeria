import assert from 'node:assert/strict';
import test from 'node:test';
import { allKinds, recordsOf } from '../../../../src/shared/kinds.ts';
import { spansOf } from '../../../../src/assistant/taggers/span.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import { largeContext, largeData, tagged } from '../../../fixtures/assistant.ts';

test('every record with a name is found by it, whatever its kind', () => {
  for (const [kind] of allKinds) {
    if (kind === 'measure') continue;
    const records = recordsOf(largeData, kind);
    assert.ok(records.length, `the made-up data has no ${kind}`);
    for (const { id, names } of records.filter((_, index) => index % 7 === 0)) {
      const text = `tell me about ${names[0]}`;
      const question = readAndTag(text, largeContext);
      const found =
        kind === 'state'
          ? spansOf(question, 'place').some(({ value }) => value.states.includes(id))
          : kind === 'topic'
            ? spansOf(question, 'topic').some(({ value }) => value.ids.includes(id))
            : spansOf(question, 'entity').some(
                ({ value }) => value.kind === kind && value.ids.includes(id),
              );
      // The states with the name of an ordinary word need "in", see the test for places.
      assert.ok(found || kind === 'state', `${kind}/${id}: ${text}`);
    }
  }
});

test('regulators and companies are found by name and short name', () => {
  const [[id, body] = []] = [...largeContext.lexicon.bodies];
  assert.ok(id && body);
  assert.deepEqual(
    tagged(`what does ${body.name} do`, 'entity')
      .map(({ value }) => value)
      .filter(({ kind }) => kind === 'body'),
    [{ kind: 'body', ids: [id] }],
  );
});

test('a name of ordinary words is transparent, and a proper name is not', () => {
  const [term] = tagged('what is a royalty plan', 'entity');
  assert.deepEqual([term?.value.kind, term?.transparent], ['term', true]);
  const [asset] = tagged('where is Abadara field', 'entity');
  assert.deepEqual([asset?.value.kind, asset?.transparent], ['asset', undefined]);
});

test('subjects that the site has no figures on are topics', () => {
  const [topic] = largeData.topics;
  assert.ok(topic);
  assert.deepEqual(
    tagged(`tell me about ${topic.label}`, 'topic').map(({ value }) => value.ids),
    [[topic.id]],
  );
});
