import assert from 'node:assert/strict';
import test from 'node:test';
import type { Metric } from '../../../../../src/shared/types.ts';
import { comparedFigures } from '../../../../../src/web/lib/comparison.ts';
import {
  briefingText,
  comparisonSummary,
  seriesCsv,
} from '../../../../../src/web/pages/overview/exports.ts';
import { makeDataset } from '../../../../fixtures/data.ts';

const dataset = makeDataset();
const metric = dataset.metrics['combined'] as Metric;

test('the summary gives the change with its sign and share', () => {
  const summary = (start: number, end: number) => {
    const rows = [start, end].map((value, index) => ({
      period: `2025-0${index + 1}`,
      value,
      status: 'reported' as const,
    }));
    const changed = { ...metric, rows };
    return comparisonSummary(changed, comparedFigures(changed, {}));
  };
  assert.equal(summary(1000, 1100), 'Jan 2025 to Feb 2025 · +100.00 kb/d (+10.00%)');
  assert.equal(summary(1100, 1000), 'Jan 2025 to Feb 2025 · −100.00 kb/d (−9.09%)');
  assert.equal(summary(5, 5), 'Jan 2025 to Feb 2025 · 0.00 kb/d (0.00%)');
  assert.equal(
    summary(0, 5),
    'Jan 2025 to Feb 2025 · +5.00 kb/d (Percentage unavailable from a zero baseline)',
  );
});

test('the briefing file holds the figures, the definition, the gaps and the source', () => {
  assert.equal(
    briefingText(dataset, metric, comparedFigures(metric, {})),
    [
      'Oil and condensate',
      'Jan 2025 to Feb 2025 · +100.00 kb/d (+10.00%)',
      '',
      'Reported values: 1,000.00 and 1,100.00 kb/d.',
      'Oil and condensate for tests.',
      'Test gaps.',
      'Oil report',
      'https://publisher.example/oil',
      '',
    ].join('\n'),
  );
});

test('the CSV file holds every month with its source and method', () => {
  const lines = seriesCsv(dataset, metric, comparedFigures(metric, {})).split('\r\n');
  assert.equal(
    lines[0],
    '\uFEFF"metric","period","geography","value","unit","status","selected_for_comparison",' +
      '"source_publisher","source_url","source_publication","source_reporting_period",' +
      '"method","gaps","reuse","refresh_frequency","revision_note"',
  );
  const source =
    '"Test publisher","https://publisher.example/oil","1 April 2025",' +
    '"January to March 2025","Test method.","Test gaps.",' +
    `"${dataset.sources['oil']?.reuse}","Monthly",""`;
  const start = '"Oil and condensate"';
  assert.deepEqual(lines.slice(1), [
    `${start},"2025-01","Nigeria","1000","kb/d","reported","true",${source}`,
    `${start},"2025-02","Nigeria","1100","kb/d","reported","true",${source}`,
    `${start},"2025-03","Nigeria","","kb/d","missing","false",${source}`,
    '',
  ]);
});

test('a row with its own source is exported and cited with that source', () => {
  const [january, february] = metric.rows;
  assert.ok(january && february);
  const mixed = { ...metric, rows: [january, { ...february, source: 'gas' }] };
  const pair = comparedFigures(mixed, {});
  const lines = seriesCsv(dataset, mixed, pair).split('\r\n');
  assert.match(lines[1] ?? '', /example\/oil"/);
  assert.match(lines[2] ?? '', /example\/gas"/);
  const briefing = briefingText(dataset, mixed, pair);
  assert.match(briefing, /example\/oil\nGas report\nhttps:\/\/publisher\.example\/gas\n$/);
  assert.equal(briefing.match(/Test gaps\./g)?.length, 1, 'the same gaps are given once');
});
