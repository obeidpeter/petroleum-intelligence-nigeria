import assert from 'node:assert/strict';
import test from 'node:test';
import { answerQuestion } from '../../../src/assistant/legacy/index.ts';
import { makeData } from '../../fixtures/dataset.ts';

const ask = (question: string, reviewerRecord?: string) =>
  answerQuestion(makeData().dataset, question, reviewerRecord);

test('a question without a month uses the latest published month', () => {
  const answer = ask('What is oil production?');
  assert.equal(answer.metric, 'combined');
  assert.deepEqual(answer.periods, ['2025-02']);
  assert.equal(
    answer.lines[0]?.text,
    'February 2025 recorded 1,100.00 kb/d for oil and condensate (reported).',
  );
  assert.deepEqual(
    answer.sources.map(({ title, period }) => [title, period]),
    [['Oil report', 'February 2025']],
  );
});

test('a comparison states the difference and the percentage', () => {
  const answer = ask('Compare domestic gas sales in January and February');
  assert.equal(
    answer.lines.find((line) => line.type === 'Calculation')?.text,
    'From January 2025 to February 2025, the reported figure fell by 10.00 MMSCF (20.00%).',
  );
});

test('a change question about one month compares it with the month before', () => {
  assert.deepEqual(ask('How did crude oil change in February 2025?').periods, [
    '2025-01',
    '2025-02',
  ]);
});

test('each month cites its own source', () => {
  const { dataset } = makeData();
  const january = dataset.metrics['gas']?.rows[0];
  assert.ok(january);
  january.source = 'oil';
  const answer = answerQuestion(dataset, 'Gross gas production in January and March 2025');
  assert.deepEqual(
    answer.sources.map(({ title, period }) => [title, period]),
    [
      ['Oil report', 'January 2025'],
      ['Gas report', 'March 2025'],
    ],
  );
});

test('a month without a figure is reported as unavailable', () => {
  for (const month of ['March 2025', 'June 2025']) {
    const answer = ask(`Crude oil in ${month}`);
    assert.equal(answer.title, 'A requested period is unavailable');
    assert.match(answer.lines[0]?.text ?? '', new RegExp(`no verified figure for ${month}\\.`));
    assert.match(answer.lines[0]?.text ?? '', /latest available month .* is February 2025/);
  }
});

test('a series without any figure says so', () => {
  const { dataset } = makeData();
  for (const row of dataset.metrics['gas']?.rows ?? []) row.value = null;
  assert.equal(
    answerQuestion(dataset, 'Gross gas production').title,
    'No verified figures available',
  );
});

test('questions about assets, terms and states use their own records', () => {
  const asset = ask('Tell me about Alpha terminal');
  assert.equal(asset.atlas, 'terminal');
  assert.equal(asset.sources[0]?.url, 'https://operator.example/alpha');
  assert.equal(ask('What does MMSCF mean?').lines[0]?.text, 'A gas volume.');
  assert.equal(ask('Oil production in Rivers').title, 'State-level series unavailable');
});

test('only a reviewer sees the synthetic record', () => {
  assert.equal(ask('Show the restricted fixture').title, 'Reviewer permission required');
  assert.equal(ask('Show the restricted fixture', 'TEST-RECORD').lines[0]?.text, 'TEST-RECORD');
});
