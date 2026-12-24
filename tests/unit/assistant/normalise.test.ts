import assert from 'node:assert/strict';
import test from 'node:test';
import { toPlain } from '../../../src/assistant/normalise/plain.ts';
import { readQuestion } from '../../../src/assistant/normalise/index.ts';
import { applySynonyms } from '../../../src/assistant/normalise/synonyms.ts';
import { tokenise } from '../../../src/assistant/normalise/tokenise.ts';
import { largeContext } from '../../fixtures/assistant.ts';

const words = (text: string) => tokenise(text).map((token) => token.text);
const read = (text: string) =>
  readQuestion(text, largeContext.lexicon).tokens.map((token) => token.text);

test('text becomes plain, and every character knows its place in the original', () => {
  const plain = [
    ['Ọ̀rọ̀', 'oro'],
    ['“Oil” – June’s', '"oil" - june\'s'],
    ['ＪＵＮＥ ２０２６', 'june 2026'],
    ['oil\u00a0\u200bin\tJune', 'oil in june'],
    ['İstanbul', 'istanbul'],
    ['\u0301oil', 'oil'],
    // One character that would become a whole sentence stays as it is.
    ['\ufdfa oil', '\ufdfa oil'],
    ['½ oil', '1\u20442 oil'],
  ] as const;
  for (const [original, expected] of plain) {
    const { text, starts, ends } = toPlain(original);
    assert.equal(text, expected);
    assert.equal(starts.length, text.length);
    assert.equal(ends.length, text.length);
    for (const [index, start] of starts.entries())
      assert.ok(start < (ends[index] as number) && (ends[index] as number) <= original.length);
  }
});

test('a question is split into words', () => {
  const cases: [string, string[]][] = [
    ['What was oil production?!', ['what', 'was', 'oil', 'production']],
    ['non-associated gas', ['non', 'associated', 'gas']],
    ['1,687.71 kb/d', ['1687.71', 'kb', 'd']],
    ['1,687,710 barrels', ['1687710', 'barrels']],
    ['May, 2026', ['may', '2026']],
    ['the D.P.R. and N.N.P.C', ['the', 'dpr', 'and', 'nnpc']],
    ['2nd 9ja 2a127 5kg 12.5kg', ['2nd', '9ja', '2a127', '5', 'kg', '12.5', 'kg']],
    ["what's it, don't", ['what', 'is', 'it', 'do', 'not']],
    ['20% & ₦5', ['20', 'percent', 'and', 'naira', '5']],
    ['', []],
    ['?!… 🙂', []],
    // Signs that say something are words, and decoration is none.
    ['₹ and ¥ oil', ['₹', 'and', '¥', 'oil']],
    ['oil ↓ 📉', ['oil', '↓', '📉']],
    ['oil ≠ gas', ['oil', '≠', 'gas']],
    ['oil 💰 ✨ 🛢️', ['oil', '💰']],
    ['🇬🇭 oil', ['🇬🇭', 'oil']],
    ['🇳🇬 oil', ['nigeria', 'oil']],
  ];
  for (const [text, expected] of cases) assert.deepEqual(words(text), expected, text);
});

test('a word keeps its form, its place and the signs before it', () => {
  const text = 'Was  NNPC’s output, in June-July?';
  const tokens = tokenise(text);
  for (const token of tokens) assert.equal(text.slice(token.start, token.end), token.surface);
  const [, owner, output, , june, july] = tokens;
  assert.deepEqual([owner?.surface, owner?.text, owner?.possessive], ['NNPC’s', 'nnpc', true]);
  assert.deepEqual([output?.capitalised, june?.capitalised], [false, true]);
  assert.equal(july?.gap, '-');
  assert.equal(tokens[3]?.gap, ',');
  assert.deepEqual(
    tokenise("the companies' output").map((token) => token.possessive),
    [false, true, false],
  );
  assert.equal(tokenise("'oil sales' in June")[1]?.possessive, false);
});

test('synonyms replace whole words and keep the place of the old ones', () => {
  const text = 'wetin be oil prod vs min';
  const tokens = applySynonyms(tokenise(text));
  assert.deepEqual(
    tokens.map((token) => token.text),
    ['what', 'is', 'oil', 'production', 'versus', 'minimum'],
  );
  assert.deepEqual(
    tokens.map((token) => token.index),
    [0, 1, 2, 3, 4, 5],
  );
  assert.deepEqual([tokens[1]?.start, tokens[1]?.end], [0, 8]);
  assert.equal(tokens[0]?.surface, 'wetin be');
  // Not over a comma, and not inside another word.
  assert.deepEqual(
    applySynonyms(tokenise('will, you')).map((token) => token.text),
    ['will', 'you'],
  );
  assert.deepEqual(
    applySynonyms(tokenise('product')).map((token) => token.text),
    ['product'],
  );
});

test('everyday Nigerian English and short forms are read', () => {
  assert.deepEqual(
    read('abeg how much oil naija produce for Sept'),
    'please how much oil nigeria produce for sept'.split(' '),
  );
  assert.deepEqual(
    read('pls wats d gas utilization'),
    'please what is the gas utilisation'.split(' '),
  );
});

test('letters and numbers that stand for a word in messages are read as that word', () => {
  const cases: Record<string, string> = {
    'giv me d gas figure 4 june': 'give me the gas figure 4 june',
    'whr is d fee 4 dis depot': 'where is the fee for this depot',
    'how 2 start dat lpg shop, d small one': 'how to start that lpg shop the small one',
    'abt how mch gas': 'about how much gas',
    // Here the letter and the number are what they are.
    'cat d licence, class d or d': 'cat d licence class d or d',
    'price 4 million': 'price 4 million',
    '1,500 kb/d and a-d': '1500 kb d and a d',
    'top 4 of table 2': 'top 4 of table 2',
  };
  for (const [text, words] of Object.entries(cases)) assert.equal(read(text).join(' '), words);
});

test('short forms of time are read, also without a space', () => {
  assert.deepEqual(read('oil 3months 2wks 4qtrs'), 'oil 3 months 2 weeks 4 quarters'.split(' '));
  assert.deepEqual(
    read('prev mnths thru nxt wk, til the lastest'),
    'previous months through next week till the latest'.split(' '),
  );
});

test('a misspelt month is corrected beside words that need a date', () => {
  const cases: Record<string, string> = {
    'crude oil june vs agust': 'august',
    'crude oil june compared with agust': 'august',
    'crude oil in june, agust and october': 'august',
    'crude oil octobr in barrels': 'october',
    // A name of a person or a place is no month.
    'who is Jude agust': 'agust',
  };
  for (const [text, month] of Object.entries(cases)) assert.ok(read(text).includes(month), text);
});

test('a misspelt word is corrected and remembered', () => {
  const { tokens } = readQuestion('Crde oil prodction in Agust', largeContext.lexicon);
  assert.deepEqual(
    tokens.map((token) => token.text),
    ['crude', 'oil', 'production', 'in', 'august'],
  );
  assert.deepEqual(
    tokens.flatMap((token) => token.corrected ?? []),
    [
      { written: 'Crde', read: 'crude' },
      { written: 'prodction', read: 'production' },
      { written: 'Agust', read: 'August' },
    ],
  );
});

test('a misspelt word that could be two others is left alone', () => {
  const { tokens } = readQuestion('oil in Jund', {
    ...largeContext.lexicon,
    isKnown: (word) => word !== 'jund',
    closest: () => ['june', 'jung'],
  });
  const last = tokens.at(-1);
  assert.equal(last?.text, 'jund');
  assert.equal(last?.corrected, undefined);
  assert.deepEqual(last?.candidates, ['June', 'jung']);
});

test('synonyms never take away a word that says something', () => {
  // These once became "please" and "i", so the future was lost.
  assert.deepEqual(
    read('how much oil will you produce'),
    'how much oil will you produce'.split(' '),
  );
  assert.deepEqual(read('oil i will produce'), 'oil i will produce'.split(' '));
  assert.deepEqual(read('natural gas production'), ['gas', 'production']);
});

test('a word is read as a misspelt month only where a date stands', () => {
  for (const text of [
    'oil in Agust',
    'oil Agust 2026',
    '3 Agust oil',
    'gas production agust',
    'agust gas production',
    'oil since agust',
  ])
    assert.ok(read(text).includes('august'), text);
  for (const text of ['Hello Agust, what is oil production', 'ask Agust about it', 'Agust'])
    assert.ok(!read(text).includes('august'), text);
});
