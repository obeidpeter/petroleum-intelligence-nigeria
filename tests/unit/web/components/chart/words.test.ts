// What a chart says: its sentence, its notes, a month for a screen reader, and its files.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  showMeasures,
  spanOf,
  type ChartMeasure,
  type ChartMode,
} from '../../../../../src/web/components/chart/figures.ts';
import { citeChart, type ChartSource } from '../../../../../src/web/components/chart/citing.ts';
import { toFileName, toRows } from '../../../../../src/web/components/chart/rows.ts';
import { framesOf } from '../../../../../src/web/components/chart/plan.ts';
import {
  describeRange,
  newestMonth,
  notesFor,
  speakMonth,
  summarize,
} from '../../../../../src/web/components/chart/words.ts';
import { charted, monthsFrom } from './examples.ts';

const oil = charted(
  'Oil',
  monthsFrom('2025-01', [
    100,
    120,
    90,
    'missing',
    110,
    [105.5, 'provisional'],
    'not_yet_published',
  ]),
);
const rigs = charted('Rigs', monthsFrom('2025-01', [30, 30, 31, 31]), { unit: 'rigs', digits: 0 });
const show = (measures: readonly ChartMeasure[], mode?: ChartMode, from = '2025-01') =>
  showMeasures(measures, from, '2025-07', mode);
const notes = (measures: readonly ChartMeasure[], options = {}, mode?: ChartMode) => {
  const figures = show(measures, mode);
  return notesFor(figures, framesOf(figures, options));
};

test('a chart starts with the newest month that all measures have', () => {
  assert.equal(newestMonth(show([oil])), 5);
  assert.equal(newestMonth(show([oil, rigs])), 2);
  // None in common: the newest one that any of them has.
  assert.equal(newestMonth(show([rigs, charted('b', monthsFrom('2025-05', [1]))])), 4);
  assert.equal(newestMonth(show([charted('b', monthsFrom('2025-05', ['missing']))])), 6);
});

test('the sentence names the newest, the highest and the lowest figure', () => {
  assert.equal(
    summarize(show([oil])),
    'Oil: 105.5 kb/d in June 2025, provisional. Highest in February 2025 at 120.0 kb/d, lowest in March 2025 at 90.0 kb/d.',
  );
  // The highest value stands in two months, and the lowest too.
  assert.match(
    summarize(show([rigs])),
    /Highest in March and April 2025 at 31 rigs, lowest in January and February 2025 at 30 rigs/,
  );
  assert.match(
    summarize(show([oil], 'mom')),
    /^Change from the month before\. Oil: −4\.1% in June/,
  );
  assert.match(summarize(show([oil], 'index')), /^Index, 100 in January 2025\. Oil: 105\.5 in/);
});

test('without figures there is no sentence, and one figure has no highest month', () => {
  assert.equal(summarize(show([rigs], 'value', '2025-05')), '');
  assert.equal(
    summarize(show([oil], 'value', '2025-06')),
    'Oil: 105.5 kb/d in June 2025, provisional.',
  );
  assert.equal(
    summarize(show([oil, rigs], 'value', '2025-06')),
    'Oil: 105.5 kb/d in June 2025, provisional. Rigs: not published yet.',
  );
});

test('the notes say where an axis starts, which month is 100 and what is missing', () => {
  assert.deepEqual(notes([oil]), [
    'The axis starts at 90 kb/d, not at zero.',
    'Oil: no usable figure for April 2025.',
  ]);
  assert.deepEqual(notes([oil], { zero: true })[0], 'The axis starts at zero.');
  assert.equal(notes([oil, rigs])[0], 'The axes start at 90 kb/d and 30 rigs, not at zero.');
  assert.deepEqual(notes([rigs], {}, 'yoy'), []);
  assert.equal(
    notes([rigs, charted('b', monthsFrom('2025-08', [1]))]).at(-1),
    'b has no line: before the first month on record.',
  );
  assert.equal(notes([oil], {}, 'mom')[0], 'The strong line is zero: no change.');
  assert.equal(
    notes([oil, rigs], {}, 'index')[0],
    'Every line is 100 in January 2025, the first month that all of them have.',
  );
});

test('a month that is still to come in the middle of a record is a gap too', () => {
  const measure = charted('Rigs', monthsFrom('2025-01', [30, 'not_yet_published', 31]));
  assert.equal(notes([measure]).at(-1), 'Rigs: not published yet for February 2025.');
});

test('a screen reader hears the month, the figures and how final they are', () => {
  const both = show([oil, rigs]);
  assert.equal(speakMonth(both, 0), 'January 2025, reported. Oil: 100.0 kb/d. Rigs: 30 rigs');
  assert.equal(
    speakMonth(both, 5),
    'June 2025. Oil: 105.5 kb/d, provisional. Rigs: not published yet',
  );
  assert.equal(speakMonth(both, 6), 'July 2025. Oil: not published yet. Rigs: not published yet');
});

// ---------- Files and citation ----------

const sources: ChartSource[] = ['a', 'b', 'unused'].map((id) => ({
  id,
  name: id,
  publisher: `Publisher ${id}`,
  title: `Document ${id}`,
  url: `https://${id}.example/`,
  readOn: '2025-08-01',
}));

test('the file has the exact figure, the status and the source of each month', () => {
  const measure = charted('Oil', [
    ...monthsFrom('2025-01', [1234.5678]),
    ...monthsFrom('2025-02', [[1300, 'provisional'], 'missing'], 'b'),
  ]);
  const rows = toRows(showMeasures([measure], '2025-01', '2025-03'), sources);
  assert.deepEqual(rows, [
    ['Month', 'Oil, kb/d', 'Oil, status', 'Source'],
    [
      ...['2025-01', 1234.5678, 'reported'],
      'Publisher a, Document a. https://a.example/ (read on 1 August 2025).',
    ],
    [
      ...['2025-02', 1300, 'provisional'],
      'Publisher b, Document b. https://b.example/ (read on 1 August 2025).',
    ],
    ['2025-03', null, 'no usable figure', ''],
  ]);
});

test('a file with an index or a change says what its numbers are and who worked them out', () => {
  const months = monthsFrom('2025-01', [100, 110, 'not_yet_published']);
  const oil = charted('Oil', months);
  const share = charted('Share', months, { unit: '%' });
  const rowsIn = (mode: ChartMode) =>
    toRows(showMeasures([oil, share], '2025-01', '2025-03', mode), sources);
  const source =
    'Publisher a, Document a. https://a.example/ (read on 1 August 2025). Calculated by this site from the published figures.';
  assert.deepEqual(rowsIn('index'), [
    [
      ...['Month', 'Oil, index (January 2025 = 100)', 'Oil, status'],
      ...['Share, index (January 2025 = 100)', 'Share, status', 'Source'],
    ],
    ['2025-01', 100, 'reported', 100, 'reported', source],
    ['2025-02', 110, 'reported', 110, 'reported', source],
    ['2025-03', null, 'not published yet', null, 'not published yet', ''],
  ]);
  const [head, , change] = rowsIn('mom');
  assert.deepEqual(head, [
    ...['Month', 'Oil, change from the month before, %', 'Oil, status'],
    ...['Share, change from the month before, percentage points', 'Share, status', 'Source'],
  ]);
  assert.deepEqual(change, ['2025-02', 10, 'reported', 10, 'reported', source]);
  assert.deepEqual(rowsIn('yoy')[0]?.slice(0, 2), [
    'Month',
    'Oil, change from the same month a year earlier, %',
  ]);
});

test('no citation or name claims a month that has no figure yet', () => {
  const measure = charted('Oil', monthsFrom('2025-01', ['missing', 1, 2, 'not_yet_published']));
  const figures = showMeasures([measure], '2025-01', '2025-12');
  assert.deepEqual(spanOf(figures), { first: '2025-02', last: '2025-03' });
  assert.equal(describeRange(figures), 'February and March 2025');
  const [cited] = citeChart(figures, sources, { title: 'Oil', openedOn: '2026-12-24' });
  assert.match(cited ?? '', /^Publisher a, Document a\. Oil, February and March 2025\. /);
  // Without any figure the months of the chart are all there is to name.
  const empty = showMeasures(
    [charted('Gas', monthsFrom('2025-01', ['missing']))],
    '2025-01',
    '2025-04',
  );
  assert.deepEqual(spanOf(empty), { first: '2025-01', last: '2025-04' });
});

test('a citation names every document behind the figures and no other, and this site', () => {
  const measure = charted('Oil', [
    ...monthsFrom('2025-01', [1]),
    ...monthsFrom('2025-02', [2], 'b'),
  ]);
  const citations = citeChart(showMeasures([measure], '2025-01', '2025-02'), sources, {
    ...{ title: 'Oil', openedOn: '2026-12-24' },
  });
  assert.deepEqual(citations, [
    'Publisher a, Document a. Oil, January and February 2025. https://a.example/ (read on 1 August 2025).',
    'Publisher b, Document b. https://b.example/ (read on 1 August 2025).',
    'As shown by Petroleum Intelligence Nigeria, opened on 24 December 2026.',
  ]);
});

test('a file has a plain name', () => {
  assert.equal(toFileName('Oil and condensate, kb/d'), 'oil-and-condensate-kb-d');
});
