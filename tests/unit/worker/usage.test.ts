import assert from 'node:assert/strict';
import test from 'node:test';
import { toAsk } from '../../../src/assistant/account/refuse.ts';
import type { AskResponse } from '../../../src/assistant/contract.ts';
import { answer as exact } from '../../../src/assistant/index.ts';
import { answer } from '../../../src/worker/understanding/index.ts';
import { predict } from '../../../src/worker/understanding/model.ts';
import { propose } from '../../../src/worker/understanding/plan.ts';
import { examples } from '../../../src/worker/understanding/examples.gen.ts';
import {
  leftOver,
  reviewed,
  standsAsTaught,
  type Left,
  type Why,
} from '../../../src/worker/understanding/usage.ts';
import { realContext } from '../../fixtures/assistant.ts';

const { data, now } = realContext;
const ask = (q: string) => answer(data, q, { now });
/** The exact path could use no word, and knows none. */
const all: Left = () => ({ obstacle: 'unknown' });
/** It could use every word but these. */
const only =
  (words: Record<string, Why>): Left =>
  (word) =>
    words[word];

test('a question must read like one example of the proposed request', () => {
  // After "what did we", "record" asks for a figure. After "a", it asks for the highest ever.
  assert.ok(standsAsTaught('point', 'what did we record for metric in period', all));
  assert.ok(!standsAsTaught('point', 'was metric in period a record', all));
  // The model alone proposes the figure for both, and every word is one that it knows.
  assert.equal(predict('was metric in period a record')?.task, 'point');
  assert.deepEqual(propose('what did we record for metric in period'), {
    task: 'point',
    stands: true,
  });
  // The second one does not stand. It may be offered as a question, and is never answered.
  assert.deepEqual(propose('was metric in period a record'), { task: 'point', stands: false });

  // "Nigeria" for "we", and "reported" for "recorded" as train.py swaps them.
  assert.ok(standsAsTaught('zero', 'did nigeria record any metric in period', all));
  assert.ok(standsAsTaught('zero', 'were any metric reported in period', all));
  // "For" before a name may be "in", or missing. "To" is no such word.
  assert.ok(standsAsTaught('point', 'how much did metric stand at for period', all));
  assert.ok(standsAsTaught('point', 'how much did metric stand at in period', all));
  assert.ok(standsAsTaught('point', 'how much did metric stand at period', all));
  assert.ok(!standsAsTaught('point', 'what did we record for metric to period', all));
  assert.ok(standsAsTaught('change', 'how much did metric change from period to period', all));
  // The names may stand elsewhere. The other words must be those of one example.
  assert.ok(standsAsTaught('point', 'where did metric stand in period', all));
  assert.ok(standsAsTaught('point', 'in period where did metric stand', all));
  assert.ok(!standsAsTaught('point', 'where were the metric in period', all));
  assert.ok(!standsAsTaught('point', 'how much metric do we need in period', all));
  // The start of one example and the end of another make no example. "How many days could the
  // stock last" does not teach "how many rigs could there be".
  assert.ok(standsAsTaught('point', 'how many could metric last during period', all));
  assert.ok(standsAsTaught('point', 'how much did metric amount to in period', all));
  assert.ok(!standsAsTaught('point', 'how many could metric amount to in period', all));
});

test('what the exact path used, or took as changing nothing, needs no example', () => {
  const nothing: Left = () => undefined;
  assert.ok(
    standsAsTaught('point', 'kindly state the metric of the whole country in period', nothing),
  );
  const need = only({ need: { obstacle: 'unknown' } });
  assert.ok(!standsAsTaught('point', 'kindly state the metric we need in period', need));
  // Then one of the words must say what is proposed. For a chart, "chart" does.
  const chart = only({ chart: { obstacle: 'operation', operation: 'trend' } });
  assert.ok(standsAsTaught('chart', 'could i see a chart of metric from period to period', chart));
  // "In brief" is no request for a briefing, and nothing says that a plant is asked for its state.
  assert.ok(!standsAsTaught('brief', 'in brief what was metric in period', nothing));
  assert.ok(!standsAsTaught('change', 'kindly state metric from period to period', nothing));
  assert.ok(!standsAsTaught('status', 'is it facility', nothing));
});

test('a calculation that the exact path reads in a word must be the one proposed', () => {
  const average = only({ average: { obstacle: 'operation', operation: 'mean' } });
  assert.ok(standsAsTaught('mean', 'kindly average metric across period', average));
  assert.ok(!standsAsTaught('sum', 'kindly average metric across period', average));
  assert.ok(!standsAsTaught('point', 'kindly average metric across period', average));
  // A word of which it only knows that it is about a calculation agrees with nothing.
  const record = only({ record: { obstacle: 'operation' } });
  assert.ok(!standsAsTaught('high', 'was metric in period a record', record));

  // "No" belongs to a question whether there was any. "Listed" only says where the figure is.
  const none = only({
    no: { obstacle: 'dimension', negates: true },
    listed: { obstacle: 'unknown' },
  });
  assert.ok(standsAsTaught('zero', 'is it true that no metric were listed in period', none));
  assert.ok(!standsAsTaught('point', 'is it true that no metric were listed in period', none));
  // In a question about a record, nothing is worked out and no word is free.
  assert.ok(
    !standsAsTaught('status', 'is facility listed', only({ listed: { obstacle: 'unknown' } })),
  );
});

test('a question about a record must be one example as well', () => {
  assert.ok(standsAsTaught('precision', 'how reliable is the position shown for facility', all));
  assert.ok(!standsAsTaught('precision', 'how reliable is facility', all));
  assert.ok(standsAsTaught('capacity', 'what size is facility', all));
  assert.ok(!standsAsTaught('capacity', 'what size is the company that built facility', all));
  // The halves of two examples do not make one: "is ... the same as", "distinguish ... from".
  assert.ok(standsAsTaught('contrast', 'is entry the same as entry', all));
  assert.ok(!standsAsTaught('contrast', 'is entry from entry', all));
  // "Average" is "mean" in a calculation only.
  assert.ok(standsAsTaught('mean', 'average of metric in period', all));
  assert.ok(standsAsTaught('meaning', 'what does entry mean', all));
  assert.ok(!standsAsTaught('meaning', 'what does entry average', all));
  // One paragraph is the reply for every part of the industry.
  assert.ok(
    standsAsTaught('issuer', 'which authority grants the service licence for midstream work', all),
  );
  assert.ok(
    !standsAsTaught(
      'issuer',
      'which authority revoked the service licence for midstream work',
      all,
    ),
  );
});

test('a word in another sense than in the examples is no example', () => {
  // "Average" may stand for the "mean" of an example. "Mean" as a verb is not "average".
  assert.ok(standsAsTaught('mean', 'what did metric average over period', all));
  assert.ok(!standsAsTaught('mean', 'what does metric mean in period', all));
  // "Total's" is a company, whatever else the word may be.
  const sum: Why = { obstacle: 'operation', operation: 'sum' };
  assert.ok(standsAsTaught('sum', 'what was total metric in period', only({ total: sum })));
  const owner = only({ total: { ...sum, owns: true } });
  assert.ok(!standsAsTaught('sum', 'what was total metric in period', owner));
  // A word that could not be confirmed leaves a request to offer. The name of an owner leaves none.
  const loose = 'what was the total metric in period like';
  const like: Why = { obstacle: 'unknown' };
  assert.deepEqual(propose(loose, '', only({ like })), { task: 'sum', stands: false });
  assert.equal(propose(loose, '', only({ like, total: { ...sum, owns: true } })), undefined);
  assert.equal(propose('what was total metric in period', '', owner), undefined);
  // Two examples of the training ask for something else of some figures and plants.
  assert.ok(examples.point?.split('|').includes('where did metric end up in period'));
  assert.ok(!standsAsTaught('point', 'where did metric end up in period', all));
  assert.ok(examples.capacity?.split('|').includes('what volume can facility hold'));
  assert.ok(!standsAsTaught('capacity', 'what volume can facility hold', all));
  // The data on a plant is not the plant.
  const nothing: Left = () => undefined;
  assert.ok(standsAsTaught('status', 'is facility online yet', nothing));
  assert.ok(!standsAsTaught('status', 'is facility data online yet', nothing));
  assert.ok(!standsAsTaught('location', 'how do i locate figures for facility', nothing));
});

test('the starts and ends of the training may stand around an example', () => {
  assert.ok(standsAsTaught('point', 'i need to know how much metric was there in period', all));
  assert.ok(
    standsAsTaught('point', 'how much metric was there in period according to the data', all),
  );
  assert.ok(standsAsTaught('mean', 'could you work out the mean metric for period', all));
  // An example that itself starts or ends in such words is still found.
  assert.ok(standsAsTaught('point', 'please pull up metric in period', all));
  assert.ok(standsAsTaught('meaning', 'how is entry defined in the report', all));
  // A platform may be one at sea, and no figure of the site is by platform.
  assert.ok(!standsAsTaught('point', 'how much metric was there in period on the platform', all));
  // An example may lose its opening "what is". No other opening is as empty.
  assert.ok(standsAsTaught('function', 'what is the purpose of facility', all));
  assert.ok(standsAsTaught('function', 'purpose of the facility', all));
  assert.ok(standsAsTaught('sum', 'combined volume of metric from period to period', all));
  assert.ok(standsAsTaught('operator', 'who operates facility', all));
  assert.ok(!standsAsTaught('operator', 'operates facility', all));
});

test('the model proposes its request for every reviewed wording', () => {
  for (const [task, forms] of Object.entries(reviewed))
    for (const form of forms.split('|')) {
      const proposed = predict(form);
      assert.equal(proposed?.task, task, form);
      assert.ok(proposed.probability >= 0.8 && proposed.margin >= 0.55, form);
      assert.ok(standsAsTaught(task, form, all), form);
      // A wording of the training needs no review.
      assert.ok(!examples[task]?.split('|').includes(form), form);
    }
});

test('the exact path says what it could not use, and which months it read', () => {
  const { ctx } = { ctx: realContext };
  assert.deepEqual(leftOver('What was crude oil in March 2025?', ctx).times, [
    ['2025-03', '2025-03'],
  ]);
  assert.deepEqual(leftOver('Average crude oil in 2025', ctx).times, [['2025-01', '2025-12']]);
  // Two months are not the months from the one to the other.
  assert.deepEqual(leftOver('Total gas flared in March 2025 and in June 2025', ctx).times, [
    ['2025-03', '2025-03'],
    ['2025-06', '2025-06'],
  ]);
  assert.deepEqual(leftOver('Total gas flared from March 2025 to June 2025', ctx).times, [
    ['2025-03', '2025-06'],
  ]);
  // Open at one end, or counted from today: these are no months that a question names.
  assert.equal(leftOver('Plot crude oil from March 2025', ctx).times, undefined);
  assert.equal(leftOver('What was crude oil last month?', ctx).times, undefined);
  assert.deepEqual(leftOver('Who runs Bonny River Terminal?', ctx).times, []);

  assert.equal(leftOver('How much was crude oil in March 2025?', ctx).asksPrice, true);
  assert.equal(leftOver('How much crude oil was produced in March 2025?', ctx).asksPrice, false);

  const record = leftOver('Was crude oil production in March 2025 a record?', ctx);
  assert.deepEqual(record.figure('crude')('record'), { obstacle: 'operation' });
  assert.equal(record.figure('crude')('crude'), undefined);
  assert.equal(record.figure('crude')('march'), undefined);
  // For a question about a record, the name of a figure is left over as well.
  assert.ok(record.record('crude'));
  // A word that is not in the question at all was not used either.
  assert.deepEqual(record.figure('crude')('refinery'), { obstacle: 'unknown' });
  const sum = leftOver('Total up gas used in the field for 2024.', ctx);
  assert.equal(sum.figure('gas-field-use')('total')?.operation, 'sum');
  assert.equal(sum.figure('gas-field-use')('total')?.owns, undefined);
  const company = leftOver("What was Total's gas production in 2025?", ctx);
  assert.equal(company.figure('gas')('total')?.owns, true);

  // Without "production", the exact path reads the price here, and is sure of it.
  const price = leftOver('When was crude oil highest in 2025 as reported?', ctx);
  assert.equal(price.readsAnother('crude', 'crude oil'), true);
  assert.equal(price.readsAnother('price-crude', 'crude oil'), false);
  const output = leftOver('When was crude oil production highest in 2025 as reported?', ctx);
  assert.equal(output.readsAnother('crude', 'crude oil production'), false);
  // It reads "gas sold locally", and "share" as a calculation. The name of the share has more.
  const share = leftOver('In 2023, the share of gas sold locally was weakest in which month?', ctx);
  assert.equal(share.readsAnother('domestic-share', 'share of gas sold locally'), false);
  assert.equal(share.readsAnother('domestic-share', 'gas sold locally'), true);

  // A second question counts in a question about a record.
  const second = leftOver('What does Bonny River Terminal handle and how much?', ctx);
  assert.deepEqual(second.record('much'), { obstacle: 'question' });
});

/** The question that a refusal offers to ask in the place of its example, if it offers one. */
const offered = ({ blocks }: AskResponse): string | undefined =>
  blocks.flatMap((block) =>
    block.type === 'text' && block.label === toAsk
      ? (/^Did you mean: (.+)$/.exec(block.text)?.[1] ?? [])
      : [],
  )[0];
const others = ({ blocks }: AskResponse) => blocks.filter(({ label }) => label !== toAsk);

/**
 * The reply to a question that asks for something else: the refusal of the exact path, as it is or
 * with one question to ask in the place of its example. It has no figure, and it cites nothing that
 * the exact path did not cite.
 */
function refused(q: string): { kept: AskResponse; reply: AskResponse; offer: string | undefined } {
  const kept = exact(data, q, { now });
  assert.notEqual(kept.kind, 'answer', q);
  const reply = ask(q);
  const offer = offered(reply);
  if (offer === undefined) {
    assert.deepEqual(reply, kept, q);
    return { kept, reply, offer };
  }
  // Title, reading, months, sources and links are those of the refusal. So are all other blocks.
  assert.deepEqual({ ...reply, blocks: [] }, { ...kept, blocks: [] }, q);
  assert.deepEqual(others(reply), others(kept), q);
  assert.equal(reply.kind, 'not_covered', q);
  assert.equal(reply.query.periods.length, 0, q);
  assert.equal(reply.coverage, undefined, q);
  assert.ok(
    reply.blocks.every(({ type }) => type === 'text' || type === 'list'),
    q,
  );
  // The offer is the first block and one question. Every number in it is a year of the visitor.
  assert.equal(reply.blocks[0]?.label, toAsk, q);
  assert.equal(reply.blocks.filter(({ label }) => label === toAsk).length, 1, q);
  assert.match(offer, /^\p{Lu}[^?:"“”]+\?$/u, q);
  for (const number of offer.match(/\d+/g) ?? []) assert.ok(q.includes(number), q);
  // Asking it is a question that the exact path answers on its own.
  assert.equal(exact(data, offer, { now }).kind, 'answer', q);
  return { kept, reply, offer };
}

test('a question that asks for something else gets no figure, at most a question to ask', () => {
  for (const q of [
    // Another calculation, or none that the site has.
    'Was crude oil production in March 2025 a record?',
    'Is November 2026 crude oil a record?',
    'How was gas flared recorded in March 2025?',
    // Another quantity than the one in the records.
    'How much crude oil do we need in March 2025?',
    'How much crude oil could Nigeria produce in March 2025?',
    'How much crude oil did Nigeria report missing in March 2025?',
    'Plot the crude oil we need from January to June 2025',
    // A price, or a place.
    'How much was crude oil in March 2025?',
    'What was crude oil quoted at in March 2025?',
    'Where were the stacked rigs in November 2025?',
    'In March 2025 how much crude oil was produced on the platform?',
    // Other months than the ones that are named.
    'What did we record for crude oil to March 2025?',
    'Which month in 2025 had the highest crude oil on record?',
    'Total up gas flared for March 2025 and for June 2025',
    'What did crude oil production average out at in March 2025 and in June 2025?',
    'Did we ever record crude oil in March 2025?',
    'How many could active rigs amount to in March 2025?',
    // Words in another sense: a company, "signify", a destination, a price.
    "What was Total's gas production in 2025?",
    'What does gas flared mean in 2025?',
    'Where did gas exports end up in March 2025?',
    'When was crude oil highest in 2025 as reported?',
  ]) {
    // No figure, and no source: the exact path cites none in a refusal of a figure.
    const { reply } = refused(q);
    assert.deepEqual(reply.citations, [], q);
  }
  for (const q of [
    // The data on a plant, its storage, and a second question.
    'Is the Dangote refinery data online yet?',
    'How do I locate the figures for Bonny River Terminal?',
    'Are the figures for Dangote refinery exact?',
    'What volume can Bonny River Terminal hold?',
    'What does Bonny River Terminal handle and how much?',
    // Something else about a plant, a term or a business.
    'What size is the company that built Dangote refinery?',
    'Where does Dangote refinery find its crude?',
    'How reliable is Dangote refinery?',
    'What does the condensate table say?',
    'Who is responsible for the fee at Bonny River Terminal?',
    'How much working capital should I expect to obtain for an LPG refilling plant?',
  ]) {
    // Where the exact path names a plant, it shows the record with its sources. Nothing is added.
    const { kept, reply } = refused(q);
    assert.deepEqual(reply.citations, kept.citations, q);
  }
  // The exact path reads "from March 2025" up to the latest month. A chart of March alone is not it.
  const open = 'Plot crude oil from March 2025';
  assert.deepEqual(ask(open), exact(data, open, { now }));
  // "In brief" asks for a short answer. The exact path gives one, and no briefing replaces it.
  const short = 'In brief, what was gas flared in March 2025?';
  assert.equal(exact(data, short, { now }).kind, 'answer');
  assert.deepEqual(ask(short), exact(data, short, { now }));
});

test('another question than the one that the model reads is refused outright', () => {
  for (const q of [
    // A price: "how much was". The model reads the output.
    'How much was crude oil in March 2025?',
    'How much was crude oil in March 2025, like?',
    // Months that the two readers read differently: two months, and the months from one to the other.
    'Total up gas flared for March 2025 and for June 2025',
    'What did crude oil production average out at in March 2025 and in June 2025?',
    // Another figure that the exact path reads for certain: the price in "crude oil".
    'When was crude oil highest in 2025 as reported?',
    // A name written as an owner.
    "What was Total's gas production in 2025?",
    "What was Total's gas production in 2025, like?",
  ]) {
    const { offer } = refused(q);
    assert.equal(offer, undefined, q);
  }
});

test('a rewording of an example is still answered, with the figure of the exact path', () => {
  for (const [q, measure, first, last, operation] of [
    [
      'Did Nigeria record any petrol imports in October 2026?',
      'petrol-imports',
      '2026-10',
      '2026-10',
      'point',
    ],
    ['Were any stacked rigs reported in July 2024?', 'rigs-stacked', '2024-07', '2024-07', 'point'],
    [
      'Is it true that no rigs on standby were listed in March 2026?',
      'rigs-standby',
      '2026-03',
      '2026-03',
      'point',
    ],
    ['What did LPG imports come to in Aug 2025?', 'lpg-imports', '2025-08', '2025-08', 'point'],
    // "On record" is every month to the exact path, and a wording for one figure in the examples.
    ['Is crude oil for March 2025 on record?', 'crude', '2025-03', '2025-03', 'point'],
    [
      'Which month from January to October 2026 recorded the highest cooking gas supply?',
      'lpg-supply',
      '2026-01',
      '2026-10',
      'max',
    ],
    [
      'In which month of 2025 did cooking gas imports bottom out?',
      'lpg-imports',
      '2025-01',
      '2025-12',
      'min',
    ],
    [
      'Can you work out the average Bonny Light price for 2014?',
      'price-crude',
      '2014-01',
      '2014-12',
      'mean',
    ],
    ['Total up gas used in the field for 2024.', 'gas-field-use', '2024-01', '2024-12', 'sum'],
    // The exact path reads "gas sold locally" and a share of it. The share has its own figure.
    [
      'In 2023, the share of gas sold locally was weakest in which month?',
      'domestic-share',
      '2023-01',
      '2023-12',
      'min',
    ],
    ['Any rig moves recorded for April 2024?', 'rigs-moving', '2024-04', '2024-04', 'point'],
  ] as const) {
    const result = ask(q);
    assert.equal(result.kind, 'answer', q);
    assert.notEqual(exact(data, q, { now }).kind, 'answer', q);
    assert.deepEqual(result.query.measures, [measure], q);
    assert.equal(result.query.operation, operation, q);
    assert.deepEqual([result.query.periods[0], result.query.periods.at(-1)], [first, last], q);
    assert.ok(result.citations.length > 0, q);
  }
  for (const [q, entity] of [
    ['Who is the operator behind Bonny River Terminal?', 'asset/bonny'],
    ['I need the name of the operator of the KGG hub.', 'asset/nedogas-kwale-gas-hub'],
    ['Purpose of the Bonny River Terminal?', 'asset/bonny'],
    ['How exact is the map position of the Abo FPSO?', 'asset/abo-fpso'],
    [
      'What working capital should I set aside for a CNG refuelling station?',
      'route/cng-refuelling',
    ],
    ['In plain words, what is nameplate capacity?', 'term/nameplate-capacity'],
    ['Which regulator issues service permits for upstream work?', 'guide/pia-service-permits'],
  ] as const) {
    const result = ask(q);
    assert.equal(result.kind, 'answer', q);
    assert.notDeepEqual(result, exact(data, q, { now }), q);
    assert.deepEqual(result.query.entities, [entity], q);
  }
});
