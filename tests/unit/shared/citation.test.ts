import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCitation } from '../../../src/shared/citation.ts';

const report = {
  publisher: 'Nigerian Upstream Petroleum Regulatory Commission (NUPRC)',
  title: 'national oil production report',
  url: 'https://example.org/oil-production-report',
  readOn: '2026-12-23',
};

test('a citation names the publisher, the document, what it says, its address and the day', () => {
  assert.equal(
    formatCitation({
      ...report,
      statement: 'Crude oil, November 2026: 1,522.42 kb/d, provisional',
    }),
    'Nigerian Upstream Petroleum Regulatory Commission (NUPRC), national oil production report. ' +
      'Crude oil, November 2026: 1,522.42 kb/d, provisional. ' +
      'https://example.org/oil-production-report (read on 23 December 2026).',
  );
});

test('a citation of a whole document has no statement and never two full stops', () => {
  assert.equal(
    formatCitation({ ...report, title: 'Petroleum Industry Act, No. 6 of 2021.' }),
    'Nigerian Upstream Petroleum Regulatory Commission (NUPRC), Petroleum Industry Act, ' +
      'No. 6 of 2021. https://example.org/oil-production-report (read on 23 December 2026).',
  );
});

test('a title that begins with the publisher names it once', () => {
  const page = { ...report, publisher: 'Example Depots' };
  for (const [title, start] of [
    ['Example Depots: contact', 'Example Depots: contact. '],
    ['Example Depots', 'Example Depots. '],
    ['Example Depots opens a terminal', 'Example Depots, Example Depots opens a terminal. '],
  ] as const)
    assert.equal(
      formatCitation({ ...page, title }),
      `${start}https://example.org/oil-production-report (read on 23 December 2026).`,
    );
});
