// The page for questions as the worker writes it: before a question, and after a form was sent. It
// is tested with whatever the assistant answers, so no wording of an answer stands here.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AskResponse } from '../../../../src/assistant/contract.ts';
import { longestQuestion } from '../../../../src/shared/asking.ts';
import { addMonths } from '../../../../src/shared/periods.ts';
import { readAnswer } from '../../../../src/web/components/answer/read.ts';
import { choicesOf } from '../../../../src/web/pages/ask/choices.ts';
import {
  changeReading,
  questionOf,
  readingOf,
  type Reading,
} from '../../../../src/web/pages/ask/reading.ts';
import { openSite, origin, type Page } from '../site.ts';

const { data, today, open, fetch } = await openSite();
const start = await open('/ask');
const choices = choicesOf(data);

const send = (fields: Record<string, string>) =>
  open('/ask', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'text/html' },
    body: new URLSearchParams(fields).toString(),
  });
async function ask(question: string): Promise<AskResponse> {
  const response = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ question }),
  });
  assert.equal(response.status, 200, question);
  return (await response.json()) as AskResponse;
}
const offered = (page: Page) =>
  page.all('main button[name="q"]').map(({ attribs }) => attribs['value'] ?? '');

// ---------- Before a question ----------

test('the page offers a field and one question of each kind', () => {
  const field = start.one('main input[name="q"]');
  assert.equal(field.attribs['value'] ?? '', '');
  assert.ok(start.one(`label[for="${field.attribs['id']}"]`));
  const kinds = start.all('main button[name="q"] small').map((kind) => start.text(kind));
  assert.deepEqual(kinds, ['Figure', 'Comparison', 'Place', 'Permit and fee', 'Term', 'Date']);
});

test('every question that the page offers is answered, on the first and the last day of a year', async () => {
  const [year = ''] = today.split('-');
  for (const day of [today, `${year}-12-31`, `${Number(year) + 1}-01-01`]) {
    const site = await openSite({ today: day });
    const questions = offered(await site.open('/ask'));
    assert.equal(questions.length, 6);
    for (const q of questions) {
      const page = await site.open('/ask', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ q }).toString(),
      });
      // An answer names its sources. A refusal has none to cite.
      assert.ok(page.all('main .answer aside a').length, `${day}: ${q}`);
      assert.equal((await ask(q)).kind, 'answer', q);
    }
  }
});

// ---------- After a question ----------

test('a form gives the complete page: question, answer, sources and the field for the next', async () => {
  for (const question of offered(start)) {
    const [page, response] = await Promise.all([send({ q: question }), ask(question)]);
    assert.ok(page.text('.answer h2').endsWith(question));
    assert.equal(page.text('.answer-title'), response.title);
    const text = page.text('main');
    for (const { title } of response.citations) assert.ok(text.includes(title), title);
    for (const block of response.blocks) assert.ok(text.includes(block.label), block.label);
    for (const { label } of response.links) assert.ok(text.includes(label), label);
    if (response.coverage) assert.ok(page.all('.answer-label').length);
    assert.equal(page.all('main input[name="q"]').length, 1);
    assert.equal(page.all('main button[data-copy], main [data-copy]').length > 0, true);
  }
});

/** Questions that no record answers, without any words of the assistant. */
const refused = ['who won the football match', 'kilishi', '???', 'help', 'price'];

test('whoever gets no answer has a way on', async () => {
  for (const q of refused) {
    const page = await send({ q });
    const { kind } = await ask(q);
    assert.ok(page.text('.answer-title').length > 5, q);
    const ways = page.all('.answer a[href], .answer button[name="q"]');
    assert.ok(ways.length, `${kind}: ${q}`);
  }
});

test('links in answers lead to pages that exist', async () => {
  const seen = new Set<string>();
  for (const q of [...offered(start), ...refused]) {
    const page = await send({ q });
    for (const { attribs } of page.all('.answer a[href^="/"]')) seen.add(attribs['href'] ?? '');
  }
  assert.ok(seen.size > 5);
  for (const href of seen) {
    const response = await fetch(href.replace(/#.*/, ''), { headers: { accept: 'text/html' } });
    assert.equal(response.status, 200, href);
  }
});

test('a question stands in no address of the page', async () => {
  const q = 'kilishi unmistakable';
  const page = await send({ q });
  for (const { attribs } of page.all('[href], [action], [src]')) {
    const address = attribs['href'] ?? attribs['action'] ?? attribs['src'] ?? '';
    assert.ok(!address.includes('unmistakable'), address);
  }
  for (const form of page.all('main form')) assert.equal(form.attribs['method'], 'post');
  // It is in the text to copy, behind the "#".
  for (const { attribs } of page.all('[data-with-address]'))
    assert.ok(attribs['data-with-address']?.startsWith('/ask#q='));
});

test('an empty question and one that is too long are refused in the field, and kept', async () => {
  const long = 'why '.repeat(longestQuestion / 4 + 1).trim();
  for (const q of ['', '  ', long]) {
    const page = await send({ q });
    const field = page.one('main input[name="q"]');
    assert.equal(field.attribs['value'] ?? '', q.trim());
    assert.equal(field.attribs['aria-invalid'], 'true');
    const problem = page.one(`#${field.attribs['aria-describedby'] ?? 'none'}`);
    assert.ok(page.text(problem).length > 10);
    assert.equal(page.all('.answer').length, 0);
  }
});

test('markup in a question is text', async () => {
  const q = '<img src=x onerror=1> & "gas"';
  const page = await send({ q });
  assert.equal(page.all('main img').length, 0);
  assert.ok(page.text('.answer h2').endsWith(q));
});

// ---------- Changing how a question was read ----------

/** One reading of every form for a measure. */
const readingsOf = ({ id, from, to }: (typeof choices)[number]): Reading[] => {
  const start = addMonths(to, -5) < from ? from : addMonths(to, -5);
  return [
    { measure: id, month: to, against: '' },
    { measure: id, month: to, against: 'month' },
    { measure: id, month: to, against: 'year' },
    ...(['each', 'mean', 'max', 'min'] as const).map((show) => ({
      measure: id,
      show,
      from: start,
      to,
    })),
  ];
};

test('every choice in the fields is a question that the assistant reads the same way', async () => {
  for (const choice of choices)
    for (const reading of readingsOf(choice)) {
      const question = questionOf(reading, choices);
      const answer = readAnswer(await ask(question));
      assert.ok(answer, question);
      // A month without a figure for the comparison is a refusal, and still about the same measure.
      if (answer.kind !== 'answer') continue;
      const again = readingOf(answer.query, answer.coverage?.missing ?? [], choices);
      // A share over several months is an operation of its own, which the fields do not have.
      if (again) assert.deepEqual(again, reading, question);
      assert.deepEqual(answer.query?.measures, [choice.id], question);
    }
});

test('the newest figure of every measure can be chosen and is answered', async () => {
  for (const choice of choices) {
    const [first] = readingsOf(choice);
    assert.ok(first);
    const question = questionOf(first, choices);
    assert.equal((await ask(question)).kind, 'answer', question);
  }
});

test('the fields work without a script', async () => {
  const [figure = ''] = offered(start);
  const page = await send({ q: figure });
  const form = page.one('.answer form.answer-fields');
  assert.ok(page.all('button[type="submit"]', form).length);
  const fields = Object.fromEntries(
    page.all('select', form).map((select) => {
      const [chosen] = page.all('option[selected]', select);
      return [select.attribs['name'] ?? '', chosen?.attribs['value'] ?? ''];
    }),
  );
  const reading: Reading = {
    measure: fields['measure'] ?? '',
    month: fields['month'] ?? '',
    against: fields['against'] ?? '',
  };
  const next = changeReading(reading, 'against', 'year', choices);
  const changed = await send(next as Record<string, string>);
  const question = questionOf(next, choices);
  assert.ok(changed.text('.answer h2').endsWith(question));
  const [chosen] = changed.all('select[name="against"] option[selected]');
  assert.equal(chosen?.attribs['value'], 'year');
});
