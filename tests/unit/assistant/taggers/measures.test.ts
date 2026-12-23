import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Context } from '../../../../src/assistant/contract.ts';
import { contextFor } from '../../../../src/assistant/pipeline.ts';
import { siteData } from '../../../../src/data/dataset.ts';
import { loadData } from '../../../../src/data/load.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import { largeContext, tagged, today } from '../../../fixtures/assistant.ts';

const real = contextFor(
  siteData(await loadData(fileURLToPath(new URL('../../../../data', import.meta.url)))),
  today,
);

/** "crude" for one measure, "crude/gas" for an unclear name, "crude/gas?" for a part of names. */
const read = (text: string, context: Context = largeContext) =>
  tagged(text, 'measure', context).map(
    ({ value }) => value.ids.join('/') + (value.partial ? '?' : ''),
  );
const check = (cases: Record<string, string[]>, context?: Context) => {
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(read(text, context), expected, text);
};

test('every name and alias of all fifty measures is read as that measure', () => {
  for (const { measure } of largeContext.measures.values())
    for (const name of [measure.name, measure.shortName, ...measure.aliases]) {
      assert.deepEqual(read(`What was ${name} in June 2026?`), [measure.id], name);
      assert.deepEqual(read(name.toUpperCase()), [measure.id], name);
    }
});

test('a name is read with its words in another order or form', () => {
  check({
    'how much petrol did Nigeria import in June': ['petrol-imports'],
    'how much gas was flared in May 2026': ['gas-flared'],
    'how much gas did we sell locally': ['domestic'],
    'how much diesel do we consume': ['diesel-consumption'],
    'Which month did Nigeria produce the most oil?': ['combined'],
    'consumption of petrol': ['petrol-consumption'],
  });
});

test('the longest name wins, and words around it that belong to it are taken as well', () => {
  check({
    'crude oil production': ['crude'],
    'oil price': ['price-crude'],
    'non-associated gas': ['gas-nonassociated'],
    'crude oil produced': ['crude'],
  });
  const [crude] = tagged('how much crude oil did they produce in June', 'measure');
  assert.equal(crude?.surface, 'crude oil produce');
  const [combined] = tagged('combined liquids production', 'measure', real);
  assert.equal(combined?.surface, 'combined liquids production');
});

test('several measures in one question are several spans', () => {
  check({
    'petrol imports and diesel imports': ['petrol-imports', 'diesel-imports'],
    'gas exports versus domestic gas sales': ['gas-exports', 'domestic'],
    // "Flared" and "petrol" would not make a name, and "or" keeps the two apart.
    'gas flared or petrol imported': ['gas-flared', 'petrol-imports'],
  });
});

test('a joint name is two measures when the question separates them', () => {
  check(
    {
      'crude and condensate': ['combined'],
      'crude and condensate separately': ['crude', 'condensate'],
      'difference between crude and condensate': ['crude', 'condensate'],
      'crude and condensate respectively in June': ['crude', 'condensate'],
    },
    real,
  );
});

test('what is left out or included decides between a whole and its parts', () => {
  check(
    {
      'oil excluding condensate': ['crude'],
      'oil production without condensate': ['crude'],
      'crude oil only, excluding condensate': ['crude'],
      'crude not including condensate': ['crude'],
      'crude including condensate': ['combined'],
      'crude plus condensate': ['combined'],
    },
    real,
  );
});

test('a share is read as the derived measure', () => {
  check({
    'what share of gas was sold domestically': ['domestic-share'],
    'domestic share of gas production': ['domestic-share'],
    'percentage of gas flared': ['gas-flared-share'],
    'what percentage of gas production was flared': ['gas-flared-share'],
    'share of condensate in oil production': ['condensate-share'],
    'condensate share': ['condensate-share'],
    'flaring rate': ['gas-flared-share'],
    'domestic sales fell. What share of gas production is flared?': [
      'domestic',
      'gas-flared-share',
    ],
    'domestic share of gas production and gas flared': ['domestic-share', 'gas-flared'],
    // Not a share of anything.
    'by what percentage did gas production change': ['gas'],
    'oil company shares': ['combined'],
  });
});

test('words that fit several measures are reported and not decided', () => {
  check({
    rigs: ['rigs-active/rigs-standby/rigs-stacked/rigs-moving/rigs-total?'],
    'cooking gas': ['lpg-supply/lpg-supply-domestic/lpg-imports/lpg-consumption/lpg-stock-days?'],
    production: ['combined/crude/gas/condensate?'],
  });
  check({ 'domestic gas production': ['domestic/gas'] }, real);
  // A figure for the same thing from another source is offered only when it is the only one.
  assert.deepEqual(read('central bank crude figures'), ['crude-cbn?', 'crude']);
});

test('a bare product means its production, unless the question asks what it costs', () => {
  check(
    {
      'oil in June': ['combined'],
      'gas in August': ['gas'],
      'how much is oil': ['combined/crude?'],
      'how much is crude oil in June': ['combined/crude?'],
      'how much is gas production': ['gas'],
    },
    real,
  );
});

test('nothing is found in other questions', () => {
  check({ 'where is the terminal': [], hello: [], '': [], 'who are you': [] });
});

test('the golden questions about figures name the measures they expect', () => {
  const folder = fileURLToPath(new URL('../../../golden/', import.meta.url));
  // These need more than names: a limit of the data, or the figures of a report.
  const beyondNames = ['persona-analyst-040', 'reconciliation-002', 'reconciliation-004'];
  const wrong: string[] = [];
  let count = 0;
  for (const file of readdirSync(folder).filter((name) => /^[a-z-]+\.json$/.test(name))) {
    const cases = JSON.parse(readFileSync(folder + file, 'utf8')) as {
      id: string;
      question: string;
      status: string;
      expect: { measures?: Entity.Series['id'][] };
    }[];
    if (!Array.isArray(cases)) continue;
    for (const { id, question, status, expect } of cases) {
      if (status !== 'active' || !expect.measures || beyondNames.includes(id)) continue;
      count++;
      const found = [...new Set(read(question, real))].sort().join();
      if (found !== expect.measures.toSorted().join()) wrong.push(`${id}: ${found}`);
    }
  }
  assert.ok(count > 200);
  assert.deepEqual(wrong, []);
});
