import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Context } from '../../../../src/assistant/contract.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import {
  largeContext,
  largeData,
  realContext as real,
  tagged,
} from '../../../fixtures/assistant.ts';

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
      'crude oil and condensate separately, June 2026': ['crude', 'condensate'],
      'difference between crude oil and condensate': ['crude', 'condensate'],
      // A second side follows, so the joint name is the first one.
      'difference between oil and condensate and crude oil': ['combined', 'crude'],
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
      'Compare crude oil with condensate in June': ['crude', 'condensate'],
      'crude plus condensate': ['combined'],
      // Condensate is what the source has besides crude, so this is one figure.
      'condensate excluding crude oil in June': ['condensate'],
      // Taking a part from another part is a calculation of its own.
      'crude oil minus condensate': ['crude', 'condensate'],
      'oil production minus condensate': ['crude'],
    },
    real,
  );
});

test('a name with "excluding" in it matches only as it is written', () => {
  // Such aliases are in the data. Their words must not turn "excluding" into a part of any name.
  const excluding = largeData.series.find(({ aliases }) =>
    aliases.includes('crude oil excluding condensate'),
  );
  const including = largeData.series.find(({ aliases }) =>
    aliases.includes('crude oil plus condensate'),
  );
  assert.deepEqual([excluding?.id, including?.id], ['crude', 'combined']);
  for (const context of [largeContext, real]) {
    check({ 'crude oil excluding condensate': ['crude'] }, context);
    for (const text of [
      'crude oil production excluding June 2026',
      'Excluding crude, what is oil production',
      'excluding crude oil production',
      'crude excluding July',
      'oil production plus July',
    ]) {
      const spans = readAndTag(text, context).spans;
      const measures = spans.filter(({ type }) => type === 'measure');
      const cue = spans.length && /excluding|plus/i;
      assert.ok(cue && !measures.some(({ surface }) => cue.test(surface)), text);
    }
  }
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

test('a share of something else than all gas or oil is two measures', () => {
  check(
    {
      'domestic gas sales as a share of gas utilised': ['domestic', 'gas-utilised'],
      'What share of gas utilised is exported?': ['gas-utilised', 'gas-exports'],
      'share of domestic gas sales in gas utilised': ['domestic', 'gas-utilised'],
      'share of domestic gas sales and gas exports in gas utilised': [
        'domestic',
        'gas-exports',
        'gas-utilised',
      ],
      'gas flared as a share of gas': ['gas-flared-share'],
      'condensate as a share of oil production': ['condensate-share'],
      // The name of a share, and nothing after it that it could be a share of.
      'share of gas utilised': ['gas-utilised-share'],
      'Compare the flared share with the domestic share of gas': [
        'gas-flared-share',
        'domestic-share',
      ],
    },
    real,
  );
});

test('gas that is burnt off is flared, and gas that is sold abroad is exported', () => {
  check(
    {
      'how much gas did we burn off in May': ['gas-flared'],
      'gas wey dem burn for August': ['gas-flared'],
      'how much gas did we sell abroad': ['gas-exports'],
      'gas sold abroad in May': ['gas-exports'],
      // Nobody publishes how much crude oil is exported.
      'crude sold abroad': ['crude'],
      'illegal refineries wey dem burn': [],
    },
    real,
  );
});

test('"share" as a verb, or with an owner, makes no share', () => {
  check({
    'Kindly share condensate figures for August 2026': ['condensate'],
    'Can you share domestic gas sales for June 2026?': ['domestic'],
    'please share gas flared June 2026': ['gas-flared'],
    'Please share the crude oil production with me': ['crude'],
    'pls share condensate production': ['condensate'],
    // Of what the world produces, or of a joint venture.
    "What is Nigeria's share of condensate production?": ['condensate'],
    // A part of what cannot be told.
    'share of production in June 2026': ['combined/crude/gas/condensate?'],
    'What percentage of production is it?': ['combined/crude/gas/condensate?'],
  });
  check({ 'What percentage of gas is sold domestically?': ['domestic-share'] }, real);
  // "Produced" fits several figures of gas.
  const [part, ...whole] = read('What percentage of domestic gas is produced?', real);
  assert.equal(part, 'domestic');
  assert.match(whole.join(), /^gas\/.*\?$/);
});

test('"export" and "use" as something the visitor does name no gas', () => {
  check({
    'Export the oil production figure for June': ['combined'],
    'What was oil production in March, and can I export it?': ['combined'],
    'Which October oil figure should I use?': ['combined'],
    // Only the exports of gas are measured.
    'How much crude did Nigeria export': ['crude'],
    'Export volume of gas in August': ['gas-exports'],
    'How much gas is used in the field': ['gas-field-use'],
  });
});

test('a word that only tells figures apart is no figure on its own', () => {
  check(
    {
      // From "rigs at work", "rigs in storage", "gas field use" and "crude delivered to refineries".
      'Is the Port Harcourt refinery working?': [],
      'What is the storage capacity of the terminal?': [],
      'What is the delivery status of the AKK pipeline?': [],
      'What sources do you use?': [],
      'working rigs': ['rigs-active'],
      'rigs in storage': ['rigs-stacked'],
    },
    real,
  );
  // The map has a layer with this name.
  check({ 'which gas power plants are in Delta': [] }, real);
});

test('a word for a figure belongs to the product that is named with it', () => {
  check(
    {
      'How much oil does Shell produce?': ['combined'],
      'Does Bonga produce gas?': ['gas'],
      'petrol production in June': [
        'petrol-supply/petrol-supply-domestic/petrol-imports/petrol-consumption/petrol-stock-days?',
      ],
      // Only the use of other products is measured, and no sale of oil.
      'gas consumed in June': ['gas'],
      'oil sales in June': ['combined'],
      'What is the oil price, and how much do we produce?': ['price-crude', 'combined/crude?'],
    },
    real,
  );
  const [oil] = tagged('How much oil does Shell produce?', 'measure', real);
  assert.equal(oil?.surface, 'oil produce');
});

test('a second figure is about the product of the first', () => {
  check(
    {
      'petrol supply in October compared to imports': ['petrol-supply', 'petrol-imports'],
      'gas production and exports in May': ['gas', 'gas-exports'],
      'gas exports versus sales in August': ['gas-exports', 'domestic/gas-exports?'],
      'crude oil in June and production in July': ['crude', 'crude'],
      // Two products, or a figure that nobody publishes for the product.
      'How much gas did we use, and did we import petrol': ['gas', 'petrol-imports'],
      'crude production in June compared with exports': ['crude'],
      'diesel price in May': [],
    },
    real,
  );
});

test('two figures share the words that both have', () => {
  check(
    {
      'petrol and diesel imports': ['petrol-imports', 'diesel-imports'],
      'petrol, diesel and LPG supply': ['petrol-supply', 'diesel-supply', 'lpg-supply'],
      'associated and non-associated gas': ['gas-associated', 'gas-nonassociated'],
      'active and stacked rigs': ['rigs-active', 'rigs-stacked'],
      'rigs active, on standby and stacked': ['rigs-active', 'rigs-standby', 'rigs-stacked'],
      'petrol, diesel and cooking gas supply': ['petrol-supply', 'diesel-supply', 'lpg-supply'],
      'petrol, diesel or aviation fuel consumption': [
        'petrol-consumption',
        'diesel-consumption',
        'aviation-fuel-consumption',
      ],
      'gas to power, industry and commercial': [
        'gas-to-power',
        'gas-to-industry',
        'gas-to-commercial',
      ],
      'gas flared and utilised': ['gas-flared', 'gas-utilised'],
      'oil and gas production': ['combined', 'gas'],
      'gas production and petrol imports': ['gas', 'petrol-imports'],
      // Nobody publishes these for crude oil, and it is not what is produced.
      'crude and gas exports': ['gas-exports'],
      'oil and gas sales': ['domestic/gas-exports?'],
    },
    real,
  );
});

test('a month that is left out does not make another product of crude oil', () => {
  check({ 'June crude production without May crude production': ['crude', 'crude'] }, real);
});

test('what the visitor wants to do names no figure', () => {
  check(
    {
      'I want to supply valves to Shell': [],
      'Can you export the test?': [],
      'permit to sell software': [],
    },
    real,
  );
});

test('words that fit several measures are reported and not decided', () => {
  check({
    rigs: ['rigs-active/rigs-standby/rigs-stacked/rigs-moving/rigs-total?'],
    'cooking gas': ['lpg-supply/lpg-supply-domestic/lpg-imports/lpg-consumption/lpg-stock-days?'],
    production: ['combined/crude/gas/condensate?'],
  });
  check({ 'domestic gas production': ['domestic/gas'] }, real);
});

test('a word that stands apart decides which measure is meant', () => {
  check(
    {
      // Who publishes it. With a second publisher, the two are set against each other.
      'central bank crude figures': ['crude-cbn'],
      'crude oil production in 2022 from the Central Bank figures': ['crude-cbn'],
      'according to CBN, what was crude production in 2022': ['crude-cbn'],
      'oil production in 2022 by the CBN': ['crude-cbn'],
      'crude oil production in 2022 from the NUPRC figures': ['crude'],
      'does crude oil production from the Central Bank match NUPRC': ['crude'],
      // An amount of money.
      'months with oil above $100': ['price-crude'],
      'Bonny Light above $100': ['price-crude'],
      'compare Bonny Light in June 2025 and June 2026': ['price-crude'],
      'how much Bonny Light in June 2026': ['price-crude'],
      'how much was Bonny Light last month': ['price-crude'],
      'how much is a barrel of crude': ['price-crude'],
      'how much is crude oil per barrel': ['price-crude'],
      'price of a barrel of oil in June 2026': ['price-crude'],
      'how many litres are in a barrel of oil': ['combined'],
      'how many barrels of oil did we produce': ['combined'],
      'gas above $5': ['gas'],
      // "Fuel" is petrol, and "total fuel" is not.
      'fuel imports in June 2026': ['petrol-imports'],
      'total fuel imports in June 2026': ['petrol-imports/diesel-imports/lpg-imports?'],
      // A verb between the parts of a name, or between the whole and a part of it.
      'crude that refineries received': ['crude-to-refineries'],
      'cooking gas that came from domestic plants': ['lpg-supply-domestic'],
      'what share of gas production was associated gas': ['gas', 'gas-associated'],
    },
    real,
  );
});

test('a bare product means its production', () => {
  check(
    {
      'oil in June': ['combined'],
      'gas in August': ['gas'],
      'how much is gas production': ['gas'],
      // That this asks for a price is up to the questions tagger.
      'how much is oil': ['combined'],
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
      // An empty list says that the reply is about no measure, whatever the question names.
      if (status !== 'active' || !expect.measures?.length || beyondNames.includes(id)) continue;
      count++;
      const found = [...new Set(read(question, real))].sort().join();
      if (found !== expect.measures.toSorted().join()) wrong.push(`${id}: ${found}`);
    }
  }
  assert.ok(count > 200);
  assert.deepEqual(wrong, []);
});
