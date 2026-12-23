import assert from 'node:assert/strict';
import test from 'node:test';
import { queryText } from '../../../src/shared/links.ts';
import {
  manyOf,
  month,
  oneOf,
  readQuery,
  wholeNumber,
  words,
  writeQuery,
} from '../../../src/web/lib/query.ts';

const parameters = {
  q: words({ longest: 10 }),
  kind: oneOf({
    what: 'category',
    options: { '': 'All categories', gas: 'Gas', oil: 'Oil' },
    usual: '',
  }),
  s: manyOf({
    what: 'series',
    plural: 'series',
    options: { crude: 'Crude oil', gas: 'Gas', rigs: 'Rigs' },
    usual: ['crude'],
    most: 2,
  }),
  from: month({ what: 'first month', first: '2024-01', last: '2025-03', usual: '2024-06' }),
  size: wholeNumber({ what: 'tank size', least: 1, most: 500, usual: 50 }),
};
const usual = { q: '', kind: '', s: ['crude'], from: '2024-06', size: 50 } as const;
const read = (query: string) => readQuery(new URLSearchParams(query), parameters);

test('an address without a query, or with empty fields, shows what is usual', () => {
  for (const query of ['', 'q=&kind=&s=&from=&size=', 'q=%20', 'utm_source=x&other=1'])
    assert.deepEqual(read(query), { values: usual, notices: [] }, query);
});

test('values that the page has are used', () => {
  assert.deepEqual(read('q=+oil++gas&kind=gas&s=gas,rigs&from=2025-03&size=500'), {
    values: { q: 'oil gas', kind: 'gas', s: ['gas', 'rigs'], from: '2025-03', size: 500 },
    notices: [],
  });
  // The boxes of a form send one value each.
  assert.deepEqual(read('s=gas&s=rigs').values.s, ['gas', 'rigs']);
  assert.deepEqual(read('s=gas,gas').values.s, ['gas']);
});

test('any other value gives way to one that the page has, and a sentence says so', () => {
  const cases: [query: string, values: object, notice: RegExp][] = [
    ['kind=coal', {}, /category “coal”, which this page does not have.*“All categories” instead/],
    ['kind=constructor', {}, /category “constructor”/],
    ['kind=__proto__', {}, /category “__proto__”/],
    ['kind=GAS', {}, /category “GAS”/],
    ['kind=gas&kind=oil', { kind: 'gas' }, /more than one category.*“Gas”/],
    ['s=coal', {}, /series “coal”.*It shows “Crude oil”/],
    ['s=gas,coal,peat', { s: ['gas'] }, /series “coal”, “peat”.*It shows “Gas”/],
    ['s=a,b,c,d,e', {}, /“a”, “b”, “c” and others/],
    ['s=crude,gas,rigs', { s: ['crude', 'gas'] }, /asks for 3 series\. The page shows 2 at most/],
    [
      'from=2019-05',
      { from: '2024-01' },
      /May 2019 as the first month.*January 2024 to March 2025/,
    ],
    ['from=2030-05', { from: '2025-03' }, /uses March 2025/],
    ['from=yesterday', {}, /“yesterday” as the first month\. That is not a month.*June 2024/],
    ['from=2025-13', {}, /“2025-13”/],
    ['size=0', {}, /“0” as the tank size.*from 1 to 500.*uses 50/],
    ['size=1e2', {}, /“1e2”/],
    ['size=-5', {}, /“-5”/],
    ['size=99999999999999999999', {}, /tank size/],
    ['q=words+that+go+on', { q: 'words that' }, /too long.*first 10 characters/],
    ['q=oil&q=gas', { q: 'oil' }, /more than one text to look for.*first, “oil”/],
    ['from=2024-03&from=2024-04', { from: '2024-03' }, /more than one first month.*“March 2024”/],
    ['size=5&size=6', { size: 5 }, /more than one tank size.*first, “5”/],
  ];
  for (const [query, values, notice] of cases) {
    const { values: found, notices } = read(query);
    assert.deepEqual(found, { ...usual, ...values }, query);
    assert.equal(notices.length, 1, query);
    assert.equal(notices[0]?.name, query.split('=')[0], query);
    assert.match(notices[0]?.text ?? '', notice);
  }
  assert.equal(read('kind=coal&s=coal&from=x').notices.length, 3);
});

test('a notice stays short and readable whatever the address says', () => {
  const [notice] = read(`kind=${'x'.repeat(5000)}`).notices;
  assert.ok(notice && notice.text.length < 200);
  // Signs that turn the direction of the text, and line breaks.
  assert.match(read('kind=%E2%80%AEcoal%0A%00peat').notices[0]?.text ?? '', /“coal peat”/);
});

test('a query for a link leaves out what is usual', () => {
  const write = (values: Parameters<typeof writeQuery<typeof parameters>>[0]) =>
    queryText(writeQuery(values, parameters));
  assert.equal(write(usual), '');
  assert.equal(write({}), '');
  assert.equal(write({ s: ['gas', 'rigs'], size: 7, kind: 'gas' }), '?kind=gas&s=gas,rigs&size=7');
  const values = { q: 'oil & gas', kind: 'oil', s: ['rigs'], from: '2025-01', size: 3 } as const;
  assert.deepEqual(read(write(values)), { values, notices: [] });
});
