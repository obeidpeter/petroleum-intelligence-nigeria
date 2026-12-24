// How the numbers of an answer are written, and what "Copy with citation" gives.
import assert from 'node:assert/strict';
import test from 'node:test';
import { citeAnswer } from '../../../../../src/web/components/answer/citation.ts';
import { readAnswer } from '../../../../../src/web/components/answer/read.ts';
import {
  writeCell,
  writeHead,
  writeValue,
} from '../../../../../src/web/components/answer/values.ts';

test('a value has its unit, its digits and a true minus', () => {
  assert.equal(writeValue(1716.7, 'kb/d', 2), '1,716.70 kb/d');
  assert.equal(writeValue(7.5, '%'), '7.5%');
  assert.equal(writeValue(5500, 'naira'), '₦5,500');
  assert.equal(writeValue(61.25, 'US$'), 'US$61.25');
  assert.equal(writeValue(-3.25), '−3.25');
  assert.equal(writeValue(27.9, 'US$/barrel', 2), 'US$27.90 a barrel');
});

test('a unit stands once: at the head of a column, or in its cells', () => {
  assert.equal(writeHead({ label: 'Oil', unit: 'kb/d' }), 'Oil, kb/d');
  assert.equal(writeHead({ label: 'Active rigs', unit: 'rigs' }), 'Active rigs');
  assert.equal(writeHead({ label: 'Change', unit: '%' }), 'Change');
  assert.equal(writeCell(4, { label: 'Change', kind: 'number', unit: '%', digits: 1 }), '4.0%');
  assert.equal(writeCell(4, { label: 'Oil', kind: 'number', unit: 'kb/d', digits: 1 }), '4.0');
  assert.equal(writeCell(9000, { label: 'Fee', kind: 'number', unit: 'naira' }), '₦9,000');
  assert.equal(writeCell('2025-05', { label: 'Month', kind: 'month' }), 'May 2025');
  assert.equal(writeCell(null, { label: 'Oil', kind: 'number' }), null);
});

const source = (index: number) => ({
  id: `s${index}`,
  title: `Table ${index}`,
  url: `https://a.example/${index}`,
  period: '2025',
  checkedOn: '2025-07-01',
  locators: ['Page 1', 'Section 2'],
});

test('a citation holds the question, the answer with its status, and the sources', () => {
  const answer = readAnswer({
    title: 'Oil, May 2025: 5.00 kb/d',
    blocks: [
      { type: 'stat', label: 'Oil', value: 5, unit: 'kb/d', digits: 2, status: 'provisional' },
    ],
    citations: [source(1)],
  });
  assert.ok(answer);
  assert.equal(
    citeAnswer('How much oil?', answer),
    '“How much oil?” Oil, May 2025: 5.00 kb/d, provisional. Source: Table 1, page 1, section 2, https://a.example/1 (read on 1 July 2025). Answered by Petroleum Intelligence Nigeria.',
  );
});

test('a price has its status in the citation as well', () => {
  const answer = readAnswer({
    title: 'Oil price, May 2025: US$27.90 a barrel',
    blocks: [
      {
        type: 'stat',
        label: 'Price',
        value: 27.9,
        unit: 'US$/barrel',
        digits: 2,
        status: 'reported',
      },
    ],
  });
  assert.ok(answer);
  assert.match(citeAnswer('Which price?', answer), /US\$27\.90 a barrel, reported\. Answered/);
});

test('a citation says what the answer says, when the title only names it', () => {
  const long = `${'A sentence of the definition. '.repeat(30)}The end.`;
  const defined = readAnswer({
    title: 'Oil licence',
    blocks: [{ type: 'text', label: 'Definition', text: `It lets a company drill. ${long}` }],
  });
  assert.ok(defined);
  const text = citeAnswer('What is it?', defined);
  assert.match(text, /” Oil licence\. It lets a company drill\. A sentence of the definition\. /);
  assert.ok(text.length < 500);
  // It ends with a sentence.
  assert.match(text, /definition\. Answered/);

  const fees = readAnswer({
    title: 'Two fees',
    blocks: [
      {
        type: 'table',
        label: 'Fees',
        columns: [
          { label: 'For', kind: 'text' },
          { label: 'Fee', kind: 'number', unit: 'naira' },
          { label: 'Charged', kind: 'text' },
        ],
        rows: [
          ['Permit', 5000, 'each year'],
          ['Form', null, 'once'],
        ],
      },
    ],
  });
  assert.ok(fees);
  assert.match(
    citeAnswer('What does it cost?', fees),
    /Two fees\. Fees: Permit, Fee ₦5,000, each year; Form, once\. Answered/,
  );
});

test('a citation of two figures names the month and the status of each', () => {
  const figure = (value: number, period: string, status: string) => ({
    ...{ type: 'stat', label: 'Oil', unit: 'kb/d', digits: 2 },
    ...{ value, period, status },
  });
  const answer = readAnswer({
    title: 'Oil rose',
    blocks: [figure(5, '2025-04', 'reported'), figure(6, '2025-05', 'provisional')],
  });
  assert.ok(answer);
  assert.match(
    citeAnswer('Did it rise?', answer),
    /Oil rose\. Oil, April 2025: 5\.00 kb\/d, reported\. Oil, May 2025: 6\.00 kb\/d, provisional\. /,
  );
});

test('a citation of several months says how final they are', () => {
  const answer = readAnswer({
    title: 'Oil, 2025: 60.00 kb/d in total',
    blocks: [{ type: 'calc', label: 'Total', text: 'The figures add up to 60.00 kb/d.' }],
    coverage: { requested: [], covered: [], missing: [], text: 'All 12 months are provisional.' },
  });
  assert.ok(answer);
  assert.match(citeAnswer('How much?', answer), /All 12 months are provisional\. Answered/);
});

test('a citation of many sources says how many it leaves out', () => {
  const citations = Array.from({ length: 9 }, (_, index) => source(index));
  const answer = readAnswer({ title: 'Is this all?', citations });
  assert.ok(answer);
  const text = citeAnswer('Which rules?', answer);
  assert.match(text, /^“Which rules\?” Is this all\? Sources: Table 0, /);
  assert.match(text, /; 5 more on the page of this answer\. /);
});
