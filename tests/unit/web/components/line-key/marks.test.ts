import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LineNumber } from '../../../../../src/web/components/line-key/lines.ts';
import { markPath } from '../../../../../src/web/components/line-key/marks.ts';

const lines: readonly LineNumber[] = [1, 2, 3, 4, 5, 6];

test('every line has a mark of a form of its own, around the point and closed', () => {
  assert.equal(new Set(lines.map((line) => markPath(line, [0, 0], 4))).size, lines.length);
  for (const line of lines) {
    const path = markPath(line, [100, 50], 4);
    assert.match(path, /^M.*Z$/);
    if (line === 1) continue;
    const corners = path.match(/-?[\d.]+ -?[\d.]+/g) ?? [];
    assert.ok(corners.length >= 3, path);
    for (const corner of corners) {
      const [x = 0, y = 0] = corner.split(' ').map(Number);
      const distance = Math.hypot(x - 100, y - 50);
      assert.ok(distance > 1 && distance < 6.5, `${corner} of line ${line}`);
    }
  }
});

test('a mark moves with its point and grows with its size', () => {
  assert.equal(markPath(2, [10, 10], 10), 'M0.8 0.8L19.2 0.8L19.2 19.2L0.8 19.2Z');
  assert.equal(markPath(1, [10, 10], 4), 'M6 10a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z');
});
