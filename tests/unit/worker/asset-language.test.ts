import assert from 'node:assert/strict';
import test from 'node:test';
import { answer as exact } from '../../../src/assistant/index.ts';
import { answer } from '../../../src/worker/understanding/index.ts';
import { realContext } from '../../fixtures/assistant.ts';

const { data, now } = realContext;
const ask = (question: string) => answer(data, question, { now, role: 'public' });

test('operator and state paraphrases resolve the same unique public record', () => {
  for (const [question, id, field] of [
    [
      'Which company operates the Ardova LPG terminal according to the public data?',
      'ardova-ijora-lpg-terminal',
      'operator',
    ],
    ['Who is named as operator for ANOH?', 'anoh', 'operator'],
    ['In what state is Gbarain Power Station based?', 'gbarain-power-station-nipp', 'geography'],
    [
      'In what state is Calabar Power Station based?',
      'calabar-odukpani-power-station-nipp',
      'geography',
    ],
  ] as const) {
    const asset = data.assets.find((item) => item.id === id)!;
    const reply = ask(question);
    assert.equal(reply.kind, 'answer', question);
    assert.deepEqual(reply.query.entities, ['asset/' + id]);
    assert.ok(reply.title.includes(asset[field]!), question);
    assert.ok(
      reply.citations.some((c) => asset.evidence.some((e) => e.source === c.id)),
      question,
    );
  }
});

test('gas processing capacity returns the exact rating and source, daily activity remains unavailable', () => {
  const canonical = exact(data, 'What is the capacity of ANOH Gas Processing Plant?', { now });
  assert.equal(canonical.kind, 'answer');
  for (const question of [
    'What is the rated gas processing capacity of the ANOH plant in MMSCF/d?',
    'What is ANOH rated to process per day?',
    'How much gas is the ANOH plant designed to process each day?',
  ]) {
    const reply = ask(question);
    assert.equal(reply.kind, 'answer', question);
    assert.deepEqual(reply.blocks, canonical.blocks, question);
    assert.deepEqual(reply.citations, canonical.citations, question);
  }
});

test('a pipeline route remains approximate even when the visitor asks if it is exact', () => {
  const reply = ask('Does the map show the exact route of the AKK pipeline?');
  const asset = data.assets.find((a) => a.id === 'akk')!;
  assert.equal(reply.kind, 'answer');
  assert.ok(reply.blocks.some((b) => b.type === 'text' && b.text === asset.precisionNote));
  assert.ok(reply.citations.length);
});

test('plain-language gas requests use complete sourced definitions, including both sides of a contrast', () => {
  for (const [question, ids] of [
    ['In gas reporting, what does MMSCF stand for?', ['mmscf']],
    ['What is gas shrinkage in gas reporting?', ['shrinkage']],
    ['What does the abbreviation MMSCF mean?', ['mmscf']],
    ['In gas data, what does Bscf/d mean?', ['million-cubic-feet-a-day']],
    ['Tell me what field use means in gas production.', ['field-use']],
    [
      'Can you explain the difference between associated and non-associated gas in plain language?',
      ['associated-gas', 'non-associated-gas'],
    ],
    [
      'In simple terms, how does gas flaring differ from gas venting?',
      ['gas-flaring', 'gas-venting'],
    ],
    [
      'Explain the difference between gas lift and gas reinjection in simple terms.',
      ['gas-lift', 'gas-reinjection'],
    ],
  ] as const) {
    const reply = ask(question);
    assert.equal(reply.kind, 'answer', question);
    assert.deepEqual(
      reply.query.entities,
      ids.map((id) => 'term/' + id),
    );
    for (const id of ids) {
      const t = data.glossary.find((term) => term.id === id)!;
      assert.ok(
        reply.blocks.some((b) => b.type === 'text' && b.text === t.definition),
        question,
      );
      assert.ok(
        reply.citations.some((c) => t.cites.some((e) => e.source === c.id)),
        question,
      );
    }
  }
});

test('unsupported units, recipients, use, ownership, time and extra requests stay unanswered', () => {
  for (const question of [
    'Which company owns the Ardova LPG terminal according to public data?',
    'Who operates the Ardova LPG terminal in 2023?',
    'Which firm manages the Gbaran-Ubie gas plant according to public data?',
    'How much gas did the ANOH plant actually process daily in August 2026?',
    'How much gas is the ANOH plant designed to process daily for Indorama?',
    'How much gas is the ANOH plant designed to process daily and what price?',
    'How much gas is the Gbarain power plant designed to process daily?',
    'What is the rated gas processing capacity of the ANOH plant in barrels per day?',
    'How many MMSCF per hour is the ANOH plant designed to process?',
    'Is the map route for ANOH exact?',
    'What is the rated gas processing capacity of the Kwale Gas Gathering hub in MMSCF/d?',
    'What does the acronym gas lift stand for?',
    'In gas reporting what does field use mean in December 2025?',
    'What is the distinction between an oil well and a gas well for Nigerian tax purposes?',
  ]) {
    const reply = ask(question);
    assert.notEqual(reply.kind, 'answer', question);
    assert.ok(!reply.blocks.some((b) => b.type === 'stat'), question);
  }
});
