// Every published figure, asked for by its own name and month. A new series or a new month is asked
// for as soon as it is in data/, and a month without a figure has to say so.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/assistant/index.ts';
import { formatPeriod } from '../../../src/shared/periods.ts';
import { lowerFirst } from '../../../src/assistant/respond/words.ts';
import { realContext, today } from '../../fixtures/assistant.ts';

const { data } = realContext;
/** Each row gets one of them, so that the wordings change from month to month. */
const wordings: readonly ((name: string, month: string) => string)[] = [
  (name, month) => `${name} in ${month}`,
  (name, month) => `${month} — ${name}?`,
  (name, month) => `What was ${lowerFirst(name)} for ${month}?`,
];

test('each figure is found by its name and month, and a missing one is said to be missing', () => {
  const faults = data.series.flatMap(({ name, observations }) =>
    observations.flatMap(({ period, value }, index) => {
      const question = wordings[index % wordings.length]!(name, formatPeriod(period));
      const { kind, title, blocks } = answer(data, question, { now: today });
      const shown = blocks.filter((block) => block.type === 'stat');
      const isRight =
        value === null
          ? kind === 'not_covered' && !shown.length
          : kind === 'answer' && shown.some((it) => it.value === value && it.period === period);
      return isRight ? [] : [`${question} => ${kind}: ${title}`];
    }),
  );
  assert.deepEqual(faults, []);
});

test('two months in a row are compared with the right sign', () => {
  const faults = ['combined', 'crude', 'gas', 'domestic'].flatMap((id) => {
    const { name, observations } = data.series.find((it) => it.id === id)!;
    return observations.flatMap(({ period, value }, index) => {
      const before = observations[index - 1];
      if (value === null || !before || before.value === null) return [];
      const change = value - before.value;
      const question = `Compare ${lowerFirst(name)} in ${formatPeriod(before.period)} vs ${formatPeriod(period)}`;
      const { blocks, title } = answer(data, question, { now: today });
      const isRight = blocks.some(
        (block) =>
          block.type === 'calc' &&
          typeof block.value === 'number' &&
          Math.abs(block.value - change) < 1e-6,
      );
      return isRight ? [] : [`${question} => ${title}`];
    });
  });
  assert.deepEqual(faults, []);
});
