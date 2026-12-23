// Where the parts of a chart stand, in made-up examples and for every measure of the site.
import assert from 'node:assert/strict';
import test from 'node:test';
import { siteData } from '../../../../../src/data/dataset.ts';
import { loadData } from '../../../../../src/data/load.ts';
import { listMeasures } from '../../../../../src/shared/measures.ts';
import {
  wrapText,
  type PathShape,
  type Shape,
  type TextShape,
} from '../../../../../src/web/components/chart/drawing.ts';
import {
  showMeasures,
  toChartMeasures,
  type ChartMeasure,
} from '../../../../../src/web/components/chart/figures.ts';
import { framesOf, planFrames } from '../../../../../src/web/components/chart/plan.ts';
import { makeScale } from '../../../../../src/web/components/chart/scale.ts';
import { charted, monthsFrom, textWidth } from './examples.ts';

const labels = (values: readonly number[], options: Parameters<typeof makeScale>[1]) =>
  makeScale(values, options).ticks.map(({ label }) => label);

test('an axis has round numbers and holds every value', () => {
  assert.deepEqual(labels([1230, 1737], { steps: 6 }), [
    ...['1,200', '1,300', '1,400', '1,500', '1,600', '1,700', '1,800'],
  ]);
  assert.deepEqual(labels([0.498, 0.604], { steps: 4 }), ['0.45', '0.50', '0.55', '0.60', '0.65']);
  assert.deepEqual(labels([-11, 18], { steps: 6, zero: true, suffix: '%' }), [
    ...['−15%', '−10%', '−5%', '0%', '5%', '10%', '15%', '20%'],
  ]);
  assert.deepEqual(labels([3, 9], { steps: 4, zero: true }), ['0.0', '2.5', '5.0', '7.5', '10.0']);
});

test('an axis for counts has whole numbers', () => {
  assert.deepEqual(labels([30, 31], { steps: 6, finest: 1 }), ['30', '31']);
  assert.deepEqual(labels([0, 0], { steps: 4, finest: 1 }), ['0', '1']);
});

test('one value alone, zero and very small values have an axis too', () => {
  for (const values of [[7], [0], [1e-6, 2e-6], [0.1, 0.2, 0.30000000000000004]]) {
    const { low, high, ticks } = makeScale(values, { steps: 5 });
    assert.ok(low < high && ticks.length > 1, String(values));
    // Three tenths are a little more than 0.3 for a computer.
    assert.ok(values.every((value) => value >= low && value <= high + 1e-12));
  }
  assert.throws(() => makeScale([], { steps: 5 }), RangeError);
});

test('a text is split between words, and the last line says that more was there', () => {
  assert.deepEqual(wrapText('Oil and condensate', 60, textWidth), ['Oil and', 'condensate']);
  assert.deepEqual(wrapText('Oil and condensate', 60, textWidth, 1), ['Oil and c…']);
  assert.deepEqual(wrapText('Condensate', 30, textWidth), ['Condensate']);
});

// ---------- Lines ----------

const plan = (
  measures: readonly ChartMeasure[],
  { from = '2025-01', to = '2025-12', width = 900, rem = 1, zero = false, panels = false } = {},
) => {
  const figures = showMeasures(measures, from, to);
  return planFrames(framesOf(figures, { zero, panels }), figures.periods, {
    ...{ width, rem, textWidth, panels },
  });
};
const linesIn = (shapes: readonly Shape[]) =>
  shapes.filter((shape): shape is PathShape => shape.kind === 'path' && !!shape.line);
const textsIn = (shapes: readonly Shape[]) =>
  shapes.filter((shape): shape is TextShape => shape.kind === 'text');

test('provisional months are a double line, and the step to a month belongs to it', () => {
  const months = monthsFrom('2025-01', [1, 2, 3, [4, 'provisional'], [5, 'provisional']]);
  const [plot] = plan([charted('a', months)]);
  assert.ok(plot);
  const lines = linesIn(plot.shapes);
  assert.deepEqual(
    lines.map(({ stroke, points }) => [stroke, points.length]),
    [
      ['solid', 3],
      ['double', 3],
    ],
  );
  // They meet in the last month that is final.
  assert.deepEqual(lines[0]?.points.at(-1), lines[1]?.points[0]);
  const end = plot.shapes.find((shape) => shape.kind === 'dot');
  assert.deepEqual(end, {
    kind: 'dot',
    at: [plot.x(4), plot.y(5)],
    ...{ radius: 4.5, open: true, line: 1 },
  });
});

test('a month without a figure breaks the line, and one between two gaps is a dot', () => {
  const months = monthsFrom('2025-01', [1, 2, 'missing', 3, 'missing', 2, 1]);
  const [plot] = plan([charted('a', months)]);
  assert.ok(plot);
  assert.deepEqual(
    linesIn(plot.shapes).map(({ points }) => points),
    [
      [
        [plot.x(0), plot.y(1)],
        [plot.x(1), plot.y(2)],
      ],
      [
        [plot.x(5), plot.y(2)],
        [plot.x(6), plot.y(1)],
      ],
    ],
  );
  const dots = plot.shapes.flatMap((shape) => (shape.kind === 'dot' ? [shape.at] : []));
  assert.deepEqual(dots, [
    [plot.x(3), plot.y(3)],
    [plot.x(6), plot.y(1)],
  ]);
});

test('a dotted line stands for months to come, and not for months that were left empty', () => {
  const dotted = (last: 'missing' | 'not_yet_published') => {
    const [plot] = plan([charted('a', monthsFrom('2025-01', [1, 2, last]))], { to: '2025-03' });
    return plot?.shapes.some((shape) => shape.kind === 'path' && shape.stroke === 'waiting');
  };
  assert.equal(dotted('not_yet_published'), true);
  assert.equal(dotted('missing'), false);
});

test('a bracket names the provisional months only when it is true for every line', () => {
  const provisional = monthsFrom('2025-01', [1, 2, 3, 4, [5, 'provisional'], [6, 'provisional']]);
  const final = monthsFrom('2025-01', [1, 2, 3, 4, 5, 6]);
  const words = (measures: readonly ChartMeasure[]) =>
    textsIn(plan(measures, { to: '2025-06' })[0]?.shapes ?? [])
      .map(({ text }) => text)
      .filter((text) => text.startsWith('Provisional'));
  assert.deepEqual(words([charted('a', provisional), charted('b', provisional)]), [
    'Provisional, May 2025 to Jun 2025',
  ]);
  assert.deepEqual(words([charted('a', provisional), charted('b', final)]), []);
});

test('plots below each other share one calendar', () => {
  const plots = plan([
    charted('A measure with a long name', monthsFrom('2025-01', [123_456, 123_999])),
    charted('b', monthsFrom('2025-01', [1, 2, 3]), { unit: 'rigs' }),
  ]);
  assert.equal(plots.length, 2);
  for (const index of [0, 5, 11]) assert.equal(plots[0]?.x(index), plots[1]?.x(index));
});

test('small plots share one scale from zero', () => {
  const plots = plan(
    [charted('a', monthsFrom('2025-01', [90, 95])), charted('b', monthsFrom('2025-01', [5, 6]))],
    { width: 200, panels: true },
  );
  assert.equal(plots.length, 2);
  assert.equal(plots[0]?.y(0), plots[0]?.bottom);
  assert.equal(plots[0]?.y(50), plots[1]?.y(50));
});

test('a point beside the plot belongs to the nearest month', () => {
  const [plot] = plan([charted('a', monthsFrom('2025-01', [1, 2]))]);
  assert.ok(plot);
  for (let index = 0; index < 12; index++) assert.equal(plot.monthAt(plot.x(index)), index);
  assert.equal(plot.monthAt(-50), 0);
  assert.equal(plot.monthAt(5000), 11);
});

// ---------- Every measure of the site ----------

const measures = listMeasures(siteData(await loadData('data')));
const periods = measures.flatMap(({ months }) => months.map(({ period }) => period)).sort();
const [first = '', last = ''] = [periods[0], periods.at(-1)];

/** The left and the right end of a text. */
const spanOf = ({ at: [x], text, anchor = 'start' }: TextShape, rem: number) => {
  const width = textWidth(text) * rem;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return [left, left + width] as const;
};

test('every measure can be drawn in every way, on every width, with room for its texts', () => {
  const groups = [
    ...measures.map((measure) => [measure]),
    ...measures.flatMap((_, index) => (index % 4 ? [] : [measures.slice(index, index + 4)])),
  ];
  for (const group of groups) {
    const lines = toChartMeasures(group);
    for (const [from, to] of [
      [first, last],
      ['2024-01', last],
      ['2025-01', '2025-06'],
    ] as const)
      for (const mode of ['value', 'index', 'yoy', 'mom'] as const) {
        const figures = showMeasures(lines, from, to, mode);
        for (const { width, rem, panels } of [
          { width: 984, rem: 1, panels: false },
          { width: 288, rem: 1, panels: false },
          { width: 650, rem: 2, panels: false },
          { width: 140, rem: 1, panels: true },
        ]) {
          const wide = (text: string) => textWidth(text) * rem;
          const plots = planFrames(framesOf(figures, { panels }), figures.periods, {
            ...{ width, rem, textWidth: wide, panels },
          });
          const name = `${group.map(({ id }) => id).join()} ${from} ${to} ${mode} ${width}`;
          for (const { shapes, height, top, bottom } of plots) {
            assert.ok(top < bottom && bottom < height, name);
            assert.doesNotMatch(JSON.stringify(shapes), /null|NaN/, name);
            checkTexts(shapes, { width, height, rem }, name);
            for (const line of linesIn(shapes))
              for (const [x, y] of line.points)
                assert.ok(x > 0 && x < width && y >= top - 1 && y <= bottom + 1, name);
          }
        }
      }
  }
});

/** No text leaves the picture, and none lies on another one. */
function checkTexts(
  shapes: readonly Shape[],
  { width, height, rem }: { width: number; height: number; rem: number },
  name: string,
) {
  const texts = textsIn(shapes);
  for (const text of texts) {
    const [left, right] = spanOf(text, rem);
    const message = `${name}: ${text.text}`;
    assert.ok(left >= -1 && right <= width + 1, message);
    assert.ok(text.at[1] > 0 && text.at[1] <= height, message);
  }
  texts.forEach((text, index) => {
    for (const other of texts.slice(index + 1)) {
      if (Math.abs(text.at[1] - other.at[1]) >= 11 * rem) continue;
      const [[left, right], [from, to]] = [spanOf(text, rem), spanOf(other, rem)];
      assert.ok(right <= from || to <= left, `${name}: "${text.text}" and "${other.text}"`);
    }
  });
}
