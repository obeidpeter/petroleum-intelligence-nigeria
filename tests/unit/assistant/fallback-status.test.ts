import assert from 'node:assert/strict';
import test from 'node:test';
import { latestMonth } from '../../../src/assistant/respond/blocks.ts';
import { missingBlocks } from '../../../src/assistant/intents/figures.ts';
import { makeView } from '../../fixtures/view.ts';

test('a fallback figure carries the status of its own month, even when its value is zero', () => {
  for (const status of ['provisional', 'revised', 'reported'] as const) {
    const view = makeView('rate', 'kb/d', '2025-01', [
      { value: 20, status: 'provisional' },
      { value: 0, status },
      { value: null, status: 'not_yet_published' },
    ]);
    const [several] = missingBlocks([
      { id: view.measure.id, view, periods: [], months: ['2025-03'] },
    ]);
    for (const block of [latestMonth(view), several]) {
      assert.ok(block?.type === 'text');
      const suffix = status === 'reported' ? '' : ' (' + status + ')';
      assert.ok(block.text.includes('February 2025: 0 kb/d' + suffix + '.'), block.text);
      assert.doesNotMatch(block.text, /March 2025: 0/);
    }
  }
});
