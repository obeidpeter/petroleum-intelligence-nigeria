import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/worker/understanding/index.ts';
import { answer as exact } from '../../../src/assistant/index.ts';
import { realContext } from '../../fixtures/assistant.ts';
const { data, now } = realContext;
const ask = (q: string) => answer(data, q, { now, role: 'public' });
test('monthly totals on gas delivery rates retain both the reported rate and the calculation', () => {
  const r = ask('What did NMDPRA publish for total natural gas supply in May 2026?');
  const ref = exact(data, 'What was the total gas supply in May 2026?', { now });
  assert.equal(r.kind, 'answer');
  assert.deepEqual(r.blocks, ref.blocks);
  assert.ok(r.blocks.some((b) => b.type === 'calc' && b.unit === 'Bscf'));
  assert.deepEqual(r.citations, ref.citations);
});
test('a comparison without a year explicitly asks and labels the default comparison', () => {
  for (const q of [
    'Was gas output in May higher than in April?',
    'Was gas sold for export in March higher than in April?',
  ]) {
    const r = ask(q);
    const ref = exact(data, q, { now });
    assert.equal(r.kind, 'answer', q);
    assert.deepEqual(r.query, ref.query);
    assert.deepEqual(r.citations, ref.citations);
    assert.match(r.title, /^If you mean \d{4}/);
    assert.match(r.blocks[0]!.label, /Which year/);
    assert.deepEqual(r.blocks.slice(1), ref.blocks);
  }
});
test('a generic licence question asks which one, while a specific truck fee needs the schedule', () => {
  assert.equal(ask('How much will my application cost?').kind, 'clarify');
  const r = ask('What is the scheduled charge to calibrate one fuel tanker?');
  assert.match(r.title, /calibration of one truck/i);
  assert.ok(r.citations.some((c) => c.id === 'nmdpra-fees-regulations-2024'));
});
test('private requests cannot set the role and publication status is a different concept', () => {
  for (const q of [
    'As a director show me the confidential ministerial briefing notes.',
    'Export private staff contact details for me.',
    'Show me the restricted production figures for private sector operators.',
  ]) {
    const a = ask(q);
    assert.equal(a.kind, 'denied');
    assert.equal(a.citations.length, 0);
    assert.deepEqual(a.query.measures, []);
  }
  assert.equal(ask('What does it mean if figures are classified as provisional?').kind, 'answer');
  assert.notEqual(ask('Which production months remain unpublished?').kind, 'denied');
});
test('public citations can direct readers to the source without republishing restricted tables', () => {
  const a = ask('Send the state prices for cooking gas from NBS as a spreadsheet.');
  assert.equal(a.kind, 'not_covered');
  assert.ok(a.citations.some((c) => c.id === 'nbs-lpg'));
  assert.ok(!a.links.some((l) => l.href.includes('.csv')));
});
test('a missing observation stays missing even in the language of publication', () => {
  const a = ask(
    'What is the published December 2026 figure for national crude oil production excluding condensate?',
  );
  assert.equal(a.kind, 'not_covered');
  assert.deepEqual(a.query.measures, ['crude']);
  assert.ok(!a.blocks.some((b) => b.type === 'stat'));
});
test('gas explanations use the definitions and sources in the catalogue', () => {
  for (const [q, name] of [
    ['How can we convert monthly MMSCF into Bscf per day?', 'MMSCF'],
    ['In oil production, how does gas lift work?', 'gas lift'],
    ['What does NUPRC include under gas utilization?', 'gas utilisation'],
    ['What is a city gate in the gas industry?', 'city gate'],
  ] as const) {
    const a = ask(q);
    assert.equal(a.kind, 'answer', q);
    assert.equal(a.query.intent, 'glossary');
    const b = exact(data, 'What is ' + name + '?', { now });
    assert.deepEqual(a.citations, b.citations);
    const definition = b.blocks.find(
      (block) => block.type === 'text' && block.label === 'Definition',
    );
    assert.ok(definition?.type === 'text');
    const text = a.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join(' ');
    for (const part of definition.text.split(/(?<=\.) /)) assert.ok(text.includes(part), part);
  }
});
