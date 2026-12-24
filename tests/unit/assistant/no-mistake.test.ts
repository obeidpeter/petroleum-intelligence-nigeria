// A mistake in the assistant is thrown, and the visitor then reads "Something went wrong on this
// site". So no believable question may end like that, whatever it asks for. The replies themselves
// are checked elsewhere.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trace } from '../../../src/assistant/pipeline.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { checkReplies } from '../../fixtures/whole.ts';

const { data, measures } = realContext;

/** Every name in turn with every form of question. */
function check(names: readonly string[], forms: readonly string[]): void {
  const failed = names.flatMap((name) =>
    forms.flatMap((form) => {
      const question = form.replaceAll('X', name);
      try {
        trace(question, realContext);
        return [];
      } catch (error) {
        return `${question} => ${(error as Error).message}`;
      }
    }),
  );
  assert.deepEqual(failed, []);
}

const times = [
  'in June 2026',
  'since 2024',
  'last month',
  'over the last three months',
  'in the first half of 2026',
  'in June and July 2026',
  'from Q1 to Q2 2026',
  'in Q1 and Q2 2026',
  'in 2024 and 2025',
  'now',
  'yesterday',
];

test('every figure can be asked for in every way and at every time', () => {
  const forms = [
    'X T',
    'average X T',
    'list X T',
    'why did X fall T',
    'X T as a share of oil',
    'X T and gas production now',
    'latest crude oil and X T',
    'X T minus gas flared',
    'gas since 2024 and X T',
  ];
  check(
    [...measures.values()].map(({ measure }) => measure.shortName),
    // Each form with three of the times, so that the test stays short.
    forms.flatMap((form, at) =>
      [0, 4, 8].map((step) => form.replace('T', times[(at + step) % times.length] as string)),
    ),
  );
});

test('every business route can be asked about in every way', () => {
  check(
    data.routes.map(({ name }) => name),
    [
      'how do I start X',
      'what permits do I need for X',
      'what is the local content rule for X',
      'how long does the X licence last',
      'steps for X',
      'X fees',
      'documents for X',
      'who approves X',
      'penalties for X without a licence',
      'minimum distance for X',
      'staff and training for X',
      'can I do X at home',
    ],
  );
});

test('a time belongs to the name beside it, and a share has one time', () => {
  checkReplies(`
    oil production in May 2026 and gas production now => answer: {combined 2026-05} | {gas latest}
    crude in April 2026 against latest gas => answer: {crude 2026-04} | {gas latest}
    latest crude and gas in May 2026 => answer: {crude latest} | {gas 2026-05}
    crude in April and May 2026 gas => answer: {crude 2026-04} | {gas 2026-05}
    crude in April and May 2026, gas => answer: April and May 2026
    condensate since 2025 and crude in May 2026 => answer: {crude 2026-05}
    oil and latest gas production, May 2026 => not_covered
    crude in May 2026 minus condensate in April 2026 => not_covered
    gross gas in May 2026 minus gas flared => answer: May 2026
    gross gas versus domestic gas sales for May 2026, plus domestic sales as a share of gross in 2025 => not_covered
    gas flared in May 2026 as a share of latest gas production => not_covered
    gas flared in May and June 2026 as a share of gas production => answer: May and June 2026
  `);
});

test('a reason is asked for between any two times of the same length', () => {
  checkReplies(`
    why did oil production change from Q1 to Q2 2026 => not_covered: from Q1 2026 to Q2 2026 | no reason
    why was gas flaring lower in H1 2026 than in H1 2025 => not_covered: from H1 2025 to H1 2026
    why did crude change over the last two months => not_covered: rose in November 2026
    why is 2025 condensate higher than last month => not_covered: does not say why
  `);
});
