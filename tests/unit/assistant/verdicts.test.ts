// "Was the gas flared more than 7% of gross gas?" A wrong yes or no is the worst reply there is. So
// questions are put together here with limits on both sides of the true figure, and every yes and
// every no is compared with the data. A refusal is allowed, but not for most of them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trace } from '../../../src/assistant/pipeline.ts';
import { formatPeriod } from '../../../src/shared/periods.ts';
import { realContext } from '../../fixtures/assistant.ts';

/** The words, the measure, the unit and how much smaller the figure is in that unit. */
const measures: [name: string, id: string, unit: string, divisor?: number][] = [
  ['crude oil production', 'crude', 'kb/d'],
  ['oil production', 'combined', 'million barrels a day', 1000],
  ['gas production', 'gas', 'MMSCF'],
  ['domestic gas sales', 'domestic', 'MMSCF'],
  ['the gas flared', 'gas-flared', 'MMSCF'],
  ['the oil price', 'price-crude', 'dollars a barrel'],
  ['petrol supply', 'petrol-supply', 'million litres a day'],
  ['petrol stock', 'petrol-stock-days', 'days'],
  ['cooking gas supply', 'lpg-supply', 'thousand tonnes a day'],
];
const shares: [part: string, whole: string, partId: string, wholeId: string][] = [
  ['domestic gas sales', 'gross gas', 'domestic', 'gas'],
  ['the gas flared', 'gas production', 'gas-flared', 'gas'],
  ['gas exports', 'gross gas production', 'gas-exports', 'gas'],
  ['petrol imports', 'petrol supply', 'petrol-imports', 'petrol-supply'],
  ['condensate', 'oil production', 'condensate', 'combined'],
];
const sides: [words: string, isSo: (value: number, limit: number) => boolean][] = [
  ['above', (value, limit) => value > limit],
  ['more than', (value, limit) => value > limit],
  ['at least', (value, limit) => value >= limit],
  ['below', (value, limit) => value < limit],
  ['less than', (value, limit) => value < limit],
  ['at most', (value, limit) => value <= limit],
  ['not above', (value, limit) => value <= limit],
];

const valueOf = (id: string, month: string) => {
  const value = realContext.measures.get(id)?.points.get(month)?.value;
  assert.ok(value !== undefined, `${id} in ${month}`);
  return value;
};
/** The months of a measure in turn, from the latest back. */
const monthOf = (id: string, turn: number) => {
  const months = realContext.measures.get(id)?.months.slice(-12) ?? [];
  return months[(turn * 5) % months.length] ?? '';
};

/** The questions with a yes or no that is not true. Counts how many got one at all. */
function verdictsOn(questions: readonly [question: string, isSo: boolean][]) {
  let given = 0;
  const wrong = questions.flatMap(([question, isSo]) => {
    const { kind, title } = trace(question, realContext).response;
    if (kind !== 'answer') return [];
    const verdict = /(?:^|: )(yes|no)[,.]/i.exec(title)?.[1]?.toLowerCase();
    if (!verdict) return [`${question}\n    has no yes or no: ${title}`];
    given++;
    return (verdict === 'yes') === isSo ? [] : [`${question}\n    ${title}`];
  });
  return { wrong, part: given / questions.length };
}

test('a yes or no about a limit is true', () => {
  let turn = 0;
  const { wrong, part } = verdictsOn(
    measures.flatMap(([name, id, unit, divisor = 1]) =>
      sides.flatMap(([words, isSo]) => {
        const month = monthOf(id, turn++);
        const value = valueOf(id, month) / divisor;
        return [0.93, 1.06].map((factor): [string, boolean] => {
          const limit = Number((value * factor).toFixed(value < 10 ? 2 : value < 100 ? 1 : 0));
          const amount = `${limit.toLocaleString('en')} ${unit}`;
          return [`Was ${name} ${words} ${amount} in ${formatPeriod(month)}?`, isSo(value, limit)];
        });
      }),
    ),
  );
  assert.deepEqual(wrong, []);
  assert.ok(part > 0.9, `only ${part} of the questions got a yes or no`);
});

test('a yes or no about a part of the whole is true', () => {
  let turn = 0;
  const { wrong, part } = verdictsOn(
    shares.flatMap(([name, whole, partId, wholeId]) =>
      sides.flatMap(([words, isSo]) => {
        const month = monthOf(partId, turn++);
        const share = (100 * valueOf(partId, month)) / valueOf(wholeId, month);
        const limits: [number, string][] = [
          ...[0.9, 1.1].map((factor): [number, string] => {
            const limit = Math.round(share * factor);
            return [limit, `${limit}%`];
          }),
          [50, 'half'],
          [25, 'a quarter'],
        ];
        return limits
          .filter(([limit]) => Math.abs(limit - share) > 0.01)
          .map(([limit, text]): [string, boolean] => [
            `Was ${name} ${words} ${text} of ${whole} in ${formatPeriod(month)}?`,
            isSo(share, limit),
          ]);
      }),
    ),
  );
  assert.deepEqual(wrong, []);
  assert.ok(part > 0.8, `only ${part} of the questions got a yes or no`);
});
