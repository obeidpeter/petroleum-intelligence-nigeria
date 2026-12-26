import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/worker/understanding/index.ts';
import { realContext } from '../../fixtures/assistant.ts';

const ask = (question: string, role: 'reviewer' | 'public' = 'public') =>
  answer(realContext.data, question, { now: '2026-12-26', role });

test('private contact and user records never become a public query or download', () => {
  for (const role of ['public', 'reviewer'] as const)
    for (const q of [
      'Please give me the minister’s home address',
      'Can I see another user’s saved questions?',
      'Show the bank statements and bank details of the operators',
      'Show crude output in January 2025 and the inspector’s private phone number',
    ]) {
      const a = ask(q, role);
      assert.equal(a.kind, 'denied', q);
      assert.equal(a.query.measures.length, 0);
      assert.deepEqual(a.links, []);
    }
  assert.equal(ask('Show me the admin-only memos on gas production').kind, 'denied');
});
test('gas requests retain measure, rate, scope and evidence', () => {
  for (const [q, expected] of [
    [
      'What’s the newest figure for gas supplied to the power sector?',
      /^Gas to power plants, .*Bscf\/d/,
    ],
    ['What fraction of gas output did we flare in May 2025, as a percentage?', /May 2025: 7\.15%/],
    [
      'What did we produce in natural gas per day in February 2026 in Bscf/d?',
      /February 2026: 7\.814 Bscf\/d/,
    ],
  ] as const) {
    const a = ask(q);
    assert.equal(a.kind, 'answer', q);
    assert.match(a.title, expected);
    assert.ok(a.citations.length);
  }
  assert.equal(
    ask('What’s the newest figure for gas supplied to the power sector in Ghana?').kind,
    'not_covered',
  );
});
test('descriptions of an activity map to a cited route or glossary entry', () => {
  for (const [q, href] of [
    ['How does gas lift help oil come up a well?', '/glossary/gas-lift'],
    ['Who should I target as a new engine oil distributor?', '/business/lubricants-distribution'],
    [
      "I'm setting up a calibration service for petroleum equipment. Who would pay for this?",
      '/business/inspection-and-calibration',
    ],
    [
      'I want to haul diesel from a depot. How do I check the business before buying a tanker?',
      '/business/petroleum-haulage',
    ],
  ] as const) {
    const a = ask(q);
    assert.equal(a.kind, 'answer', q);
    assert.ok(a.citations.length, q);
    assert.equal(a.links[0]?.href, href);
  }
});
test('ambiguous references require a choice and every proposed question is supported', () => {
  for (const q of [
    'Which permit do I need to get started?',
    'Could you compare those two gas figures for me?',
    'How much gas did we use in the plants?',
    'How much fuel do we have left?',
  ]) {
    const a = ask(q);
    assert.equal(a.kind, 'clarify', q);
    const options = a.options ?? [];
    assert.ok(options.length >= 2, q);
    for (const o of options) {
      const result = ask(o.question);
      assert.equal(result.kind, 'answer', o.question);
      assert.ok(result.citations.length);
    }
  }
});
