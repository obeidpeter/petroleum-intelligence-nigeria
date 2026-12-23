import assert from 'node:assert/strict';
import test from 'node:test';
import { answerText } from '../../../../../src/web/pages/assistant/briefing.ts';

test('the briefing file holds the title, every line and every source', () => {
  assert.equal(
    answerText({
      title: 'Briefing · Crude oil only',
      lines: [
        { type: 'Reported fact', text: 'One figure.' },
        { type: 'Interpretation', text: 'One meaning.' },
      ],
      sources: [{ title: 'Report', url: 'https://publisher.example/', period: 'May 2025' }],
    }),
    'Briefing · Crude oil only\n\n' +
      'Reported fact — One figure.\n\n' +
      'Interpretation — One meaning.\n\n' +
      'Report · May 2025\nhttps://publisher.example/',
  );
});
