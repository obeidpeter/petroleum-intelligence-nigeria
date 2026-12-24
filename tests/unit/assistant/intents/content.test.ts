import assert from 'node:assert/strict';
import test from 'node:test';
import calendar from '../../../../src/assistant/intents/calendar/index.ts';
import content from '../../../../src/assistant/intents/content/index.ts';
import { contextFor, trace } from '../../../../src/assistant/pipeline.ts';
import { realContext, today } from '../../../fixtures/assistant.ts';

const { data } = realContext;
const ask = (question: string, day = today) =>
  trace(question, day === today ? realContext : contextFor(data, day), {
    intents: { calendar, content },
  }).response;
const firstOf = (question: string, day = today): string => {
  const [block] = ask(question, day).blocks;
  return block?.type === 'text' ? block.text : '';
};

// ---------- Guides ----------

test('the sentence that answers comes first, then the rest of its paragraph', () => {
  const { title, citations, blocks, query } = ask('is rent refunded when i give up an area');
  const section = data.guide.find(({ id }) => id === 'pia-relinquishment')!;
  const paragraph = section.paragraphs.find(({ text }) => text.includes('Rent already paid'))!;
  assert.equal(title, section.title);
  assert.deepEqual(query.entities, [`guide/${section.id}`]);
  const [answer, more] = blocks.map((block) => (block.type === 'text' ? block.text : ''));
  assert.match(answer!, /^Rent already paid is not refunded/);
  assert.equal(answer!.length + more!.length + 1, paragraph.text.length);
  assert.deepEqual(
    citations.flatMap(({ locators }) => locators ?? []),
    paragraph.cites.map(({ locator }) => locator),
  );
});

test('an answer from a summary shows the paragraph behind it and its source', () => {
  const { blocks, citations } = ask('how much funding must I show for an onshore block');
  assert.deepEqual(
    blocks.map((block) => 'label' in block && block.label),
    ['Answer', 'In short', 'In detail'],
  );
  assert.ok(citations.length);
});

test('a number, a date or a permission that no text has is not made up for', () => {
  for (const question of [
    'when must NNPC publish its accounts',
    'how much did host communities receive last year',
    'how much is the NMDPRA fine for selling adulterated fuel',
    'how many host community trusts have been set up',
    'how much tax did Chevron pay in 2025',
    'what is the royalty rate in Ghana',
    'what was the royalty rate in 2015',
    'who is the current minister of petroleum',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

// ---------- Calendar ----------

test('a deadline comes with the days that are left', () => {
  const question = 'when does registration for the bid round close';
  assert.equal(firstOf(question), 'By 15 January 2027, in 23 days.');
  assert.equal(firstOf(question, '2027-01-14'), 'By 15 January 2027, tomorrow.');
  assert.equal(firstOf(question, '2027-01-15'), 'By 15 January 2027, today.');
  assert.equal(firstOf(question, '2027-02-20'), 'By 15 January 2027. That day has passed.');
});

test('"due" asks for the last day of a period, and "when" for all of it', () => {
  assert.equal(
    firstOf('When are bids due for the 2026 licensing round?'),
    'The last day is 15 April 2027, in 113 days. The period begins on 2 February 2027. These dates are planned.',
  );
  assert.equal(
    firstOf('when is the data access period'),
    'Planned for 2 February 2027 to 15 April 2027, which starts in 41 days.',
  );
});

test('"before a day" names the last safe day', () => {
  assert.match(
    firstOf('when is the lifting schedule due'),
    /^Due before 15 January 2027, so the last safe day is 14 January 2027, in 22 days\./,
  );
  assert.match(
    firstOf('Can I send my crude lifting schedule to NUPRC on the 15th?'),
    /^15 January 2027 is too late: it is due before 15 January 2027/,
  );
  assert.match(
    firstOf('is 20 january too late for the 0.5% levy'),
    /^No, not late\. 20 January 2027 is in time/,
  );
});

test('a yearly day that has just passed is mentioned', () => {
  assert.match(
    firstOf('NMDPRA annual report deadline', '2026-04-10'),
    /^This year’s day has passed: it was due by 31 March 2026, 10 days ago\. The next one: due by 31 March 2027, in 355 days\./,
  );
});

test('dates that one name shares are shown together, the next one first', () => {
  assert.deepEqual(ask('when must royalty estimates be sent').query.entities, [
    'event/royalty-estimates-12-months',
    'event/royalty-estimates-five-years',
  ]);
});

test('the dates of a month are listed in order, and what is not in the list is said', () => {
  const { title, blocks, query } = ask('what is due in january');
  assert.equal(title, 'In the calendar for January 2027');
  assert.equal(query.operation, 'list');
  const [list, note] = blocks;
  assert.ok(list?.type === 'list' && list.items.length > 3);
  const days = list.items.map(({ text }) => Number(text.split(' ')[0]));
  assert.deepEqual(
    days,
    days.toSorted((a, b) => a - b),
  );
  assert.ok(list.items.every(({ text }) => text.includes('January 2027')));
  assert.equal(note?.type === 'text' && note.label, 'What is not in this list');
});

test('a later round and what lies behind are not in the calendar', () => {
  for (const question of [
    'when does the 2027 licensing round start',
    'when was NUPRC last audited',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

// ---------- Blocks and tables ----------

test('blocks are counted by terrain from the list', () => {
  const count = (...terrains: string[]) =>
    data.blocks.filter(({ terrain }) => terrains.includes(terrain)).length;
  const offshore = [count('Shallow water', 'Deep offshore'), count('Shallow water')];
  assert.equal(
    firstOf('how many blocks are offshore'),
    `${offshore[0]} blocks: ${offshore[1]} in shallow water and ${count('Deep offshore')} deep offshore.`,
  );
  assert.match(firstOf('which terrain has the most blocks'), /^Most blocks are in shallow water: /);
  assert.match(
    firstOf('which block type has the fewest blocks'),
    /^The fewest blocks are in front/,
  );
});

test('a block that is not in the round is named as such', () => {
  assert.match(firstOf('is PPL 261 on offer'), /^PPL 261 is not among the \d+ blocks/);
});

test('licences are counted by type and terrain, with the day of the register', () => {
  const table = data.tables.find(({ id }) => id === 'licence-counts')!;
  const row = table.rows.find(([name]) => String(name).includes('(OML)'))!;
  const at = (id: string) => row[table.columns.findIndex((column) => column.id === id)];
  assert.equal(
    firstOf('how many OML are offshore'),
    `${Number(at('shelf')) + Number(at('deep'))} oil mining leases (OML) on the continental shelf, in shallow water and in deep offshore, in NUPRC’s register of 1 November 2026.`,
  );
});

test('a count of nought is left out, because the register names no terrain for some licences', () => {
  const [, types] = ask('how many licences are in deep offshore').blocks;
  assert.ok(types?.type === 'text' && !/\b0 /.test(types.text) && !types.text.includes('PEL'));
});

test('years that the register counts together are not given as one', () => {
  const [, why] = ask('how many licences expire in 2031').blocks;
  assert.deepEqual(why, {
    type: 'text',
    label: 'Why a group',
    text: 'The table counts these years together and has no count for 2031 alone.',
  });
});
