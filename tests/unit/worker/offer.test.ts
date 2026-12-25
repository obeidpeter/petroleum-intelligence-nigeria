// A request that the model reads, but whose words could not be confirmed, is offered as a question.
import assert from 'node:assert/strict';
import test from 'node:test';
import { toAsk } from '../../../src/assistant/account/refuse.ts';
import type { AskResponse, Operation } from '../../../src/assistant/contract.ts';
import { answer as exact } from '../../../src/assistant/index.ts';
import { fromTo, measureInText } from '../../../src/assistant/respond/words.ts';
import { askedInText } from '../../../src/shared/asking.ts';
import { formatPeriod } from '../../../src/shared/periods.ts';
import { questionsIn } from '../../../src/web/components/answer/read.ts';
import { answer } from '../../../src/worker/understanding/index.ts';
import type { Task } from '../../../src/worker/understanding/model.ts';
import { questions, series } from '../../../src/worker/understanding/series.ts';
import { cleanQuestion } from '../../../src/worker/understanding/slots.ts';
import { leftOver, type LeftOver } from '../../../src/worker/understanding/usage.ts';
import { realContext } from '../../fixtures/assistant.ts';

const ctx = realContext;
const { data, now } = ctx;
const ask = (q: string) => answer(data, q, { now });
const alone = (q: string) => exact(data, q, { now });

/** The questions that the page shows as buttons below a refusal: those that its texts name. */
const buttons = ({ blocks }: AskResponse) =>
  blocks.flatMap((block) => (block.type === 'text' ? questionsIn(block.text) : []));

/**
 * The reply to a rewording whose words could not be confirmed: the refusal of the exact path, with
 * this one question to ask. It returns what pressing the button gives.
 */
function offers(q: string, question: string): AskResponse {
  const kept = alone(q);
  assert.equal(kept.kind, 'not_covered', q);
  const reply = ask(q);
  assert.equal(reply.kind, 'not_covered', q);
  assert.deepEqual(reply.blocks[0], prose(`Did you mean: ${question}`), q);
  // The offer stands in the place of the example that the exact path ends a refusal with.
  assert.deepEqual(
    reply.blocks.slice(1),
    kept.blocks.filter(({ label }) => label !== toAsk),
    q,
  );
  assert.deepEqual({ ...reply, blocks: [] }, { ...kept, blocks: [] }, q);
  // The page has one question to press, and it is the whole of the offer.
  assert.deepEqual(buttons(reply), [question], q);
  // The exact path answers it on its own, so the model has no part in the reply to it.
  const next = ask(question);
  assert.deepEqual(next, alone(question), q);
  assert.equal(next.kind, 'answer', q);
  assert.ok(next.citations.length > 0, q);
  return next;
}
const prose = (text: string) => ({ type: 'text', label: toAsk, text });

test('a fair rewording of a figure is offered as the question that the exact path answers', () => {
  for (const [q, question, measure, first, last, operation, title] of [
    [
      'June 2026 jet fuel stock, how many days?',
      'What was aviation fuel stock in June 2026?',
      'aviation-fuel-stock-days',
      '2026-06',
      '2026-06',
      'point',
      'Days of aviation fuel stock, June 2026: 73.0 days',
    ],
    [
      'What were cooking gas receipts like in July 2025?',
      'What was cooking gas supply in July 2025?',
      'lpg-supply',
      '2025-07',
      '2025-07',
      'point',
      'Cooking gas supply, July 2025: 4.5 thousand tonnes a day',
    ],
    // A name that reads as several things takes "were", as a visitor would write it.
    [
      'What were petrol imports like in October 2026?',
      'What were petrol imports in October 2026?',
      'petrol-imports',
      '2026-10',
      '2026-10',
      'point',
    ],
    // The unit that was asked for stays in the question.
    [
      'What were oil and condensate numbers like in barrels per day in August 2026?',
      'What was oil and condensate production in August 2026 in barrels per day?',
      'combined',
      '2026-08',
      '2026-08',
      'point',
      'Oil and condensate, August 2026: 1,677,770 barrels a day',
    ],
    [
      'Crude delivered to refineries was at its weakest in which month from March to November 2026, exactly?',
      'What was the lowest month for crude received by refineries from March to November 2026?',
      'crude-to-refineries',
      '2026-03',
      '2026-11',
      'min',
    ],
    [
      'Gas flared hit its highest point in which month of 2025?',
      'What was the highest month for gas flared from January to December 2025?',
      'gas-flared',
      '2025-01',
      '2025-12',
      'max',
    ],
    [
      'Gas flared for 2025, what was the average level over the year?',
      'What was the average gas flared from January to December 2025?',
      'gas-flared',
      '2025-01',
      '2025-12',
      'mean',
    ],
    [
      'What did gas flared add up to over the whole of 2025, exactly?',
      'What was the total gas flared from January to December 2025?',
      'gas-flared',
      '2025-01',
      '2025-12',
      'sum',
    ],
    // A comparison is of the two months that are named, and it says the change in percent as well.
    [
      'How large was the swing in gas flared between January 2025 and June 2025, really?',
      'How did gas flared compare in January 2025 and June 2025?',
      'gas-flared',
      '2025-01',
      '2025-06',
      'compare',
    ],
    [
      'By what percentage did gas flared move from January 2025 to June 2025?',
      'How did gas flared compare in January 2025 and June 2025?',
      'gas-flared',
      '2025-01',
      '2025-06',
      'compare',
      'Gas flared, January and June 2025: June was 1,465.90 MMSCF (7.83%) lower',
    ],
    // A chart, a file and a briefing are questions as well.
    [
      'Can you draw the evolution of gas flared through 2025 on a chart?',
      'Can you show a chart of gas flared from January to December 2025?',
      'gas-flared',
      '2025-01',
      '2025-12',
      'trend',
    ],
    [
      'Can you send me gas flared for 2025 as a spreadsheet file?',
      'Can I download gas flared from January to December 2025 as a CSV file?',
      'gas-flared',
      '2025-01',
      '2025-12',
      'trend',
    ],
    [
      'Help me draft a short briefing about gas flared in 2025',
      'Can I have a short briefing on gas flared from January to December 2025?',
      'gas-flared',
      '2025-01',
      '2025-12',
      'trend',
      'Briefing on Gas flared · January to December 2025',
    ],
  ] as const) {
    const next = offers(q, question);
    assert.deepEqual(next.query.measures, [measure], q);
    assert.equal(next.query.operation, operation, q);
    assert.deepEqual([next.query.periods[0], next.query.periods.at(-1)], [first, last], q);
    if (title) assert.equal(next.title, title, q);
    // A refusal of a figure cites nothing, with or without the offer.
    assert.deepEqual(ask(q).citations, [], q);
  }
});

test('a fair rewording about a record is offered as a question about that record', () => {
  for (const [q, question, entity, said] of [
    [
      'Which firm has responsibility for running the Bonny River Terminal?',
      'Who operates Bonny River Terminal?',
      'asset/bonny',
      'Seplat Energy',
    ],
    [
      'Is the Bonny River Terminal still under construction or operating?',
      'What is the status of Bonny River Terminal?',
      'asset/bonny',
      'operating',
    ],
    [
      'What size was the Dangote refinery built to, really?',
      'What is the capacity of Dangote Petroleum Refinery?',
      'asset/dangote',
      '700,000 barrels per day',
    ],
    [
      'What sort of products go through the Bonny River Terminal?',
      'What does Bonny River Terminal do?',
      'asset/bonny',
      'natural gas liquids',
    ],
    [
      'How much can I trust the map pin of the Bonny River Terminal?',
      'How precise is the map position of Bonny River Terminal?',
      'asset/bonny',
      'approximate map location',
    ],
    [
      'What cash should I keep aside as working capital for an LPG refilling plant?',
      'What is the working capital for LPG refilling plant?',
      'route/lpg-refilling-plant',
      'LPG refilling plant',
    ],
    [
      'Why are condensate and crude oil listed apart?',
      'What is the difference between condensate and crude oil?',
      'term/condensate',
      'Condensate and crude oil',
    ],
    [
      'What is the fee to calibrate one truck in the NMDPRA schedule, exactly?',
      'What is the NMDPRA fee for the calibration of one truck?',
      'body/nmdpra',
      '₦10,000 per truck',
    ],
    [
      'Is it the upstream or midstream regulator that issues OGISP like?',
      'Which regulator issues service permits?',
      'term/service-permit',
      'NUPRC issues service permits for upstream work',
    ],
  ] as const) {
    const next = offers(q, question);
    assert.ok(next.query.entities.includes(entity), q);
    assert.ok(next.title.includes(said), q);
    // No fact of the record is in the offer. The reply cites what the exact path cited before.
    assert.deepEqual(ask(q).citations, alone(q).citations, q);
  }
});

test('a question that would get no figure is not offered', () => {
  // NUPRC printed no count of rigs for December 2025. For October it did.
  const rigs = ctx.measures.get('rigs-active')?.measure.months;
  assert.equal(rigs?.find(({ period }) => period === '2025-12')?.value, null);
  assert.equal(alone('What were active rigs in December 2025?').kind, 'not_covered');
  const missing = 'What were active rigs like in December 2025?';
  assert.deepEqual(ask(missing), alone(missing));
  offers('What were active rigs like in October 2025?', 'What were active rigs in October 2025?');
  // The site has no total of a count. And asked for the chart of one month, the exact path compares
  // it with the month before, which is no chart.
  for (const q of [
    'What did active rigs add up to over the whole of 2025, exactly?',
    'Can you draw the evolution of gas flared in March 2025 on a chart?',
  ])
    assert.deepEqual(ask(q), alone(q), q);
});

test('each guard of the exact path leaves no question to offer', () => {
  const route = (question: string, change: (left: LeftOver) => LeftOver = (left) => left) =>
    series(cleanQuestion(question) ?? '', ctx, alone, change(leftOver(question, ctx)));
  const fair = 'June 2026 jet fuel stock, how many days?';
  assert.deepEqual(route(fair), { offer: 'What was aviation fuel stock in June 2026?' });
  // The exact path reads a price in the question, or another figure for certain.
  assert.equal(
    route(fair, (left) => ({ ...left, asksPrice: true })),
    undefined,
  );
  assert.equal(
    route(fair, (left) => ({ ...left, readsAnother: () => true })),
    undefined,
  );
  // It reads other months, or months that have no end.
  assert.equal(
    route(fair, (left) => ({ ...left, times: [['2026-05', '2026-06']] })),
    undefined,
  );
  assert.equal(
    route(fair, (left) => ({ ...left, times: undefined })),
    undefined,
  );
  // One of the words that it could not use is written as the owner of something.
  assert.equal(
    route(fair, (left) => ({
      ...left,
      figure: (id) => (word) => {
        const why = left.figure(id)(word);
        return why && { ...why, owns: true };
      },
    })),
    undefined,
  );

  // The same in questions as they are asked. Without the guard, each of them has a reading.
  assert.equal(route('How much was crude oil in March 2025, like?'), undefined);
  assert.deepEqual(
    route('How much was crude oil in March 2025, like?', (left) => ({ ...left, asksPrice: false })),
    { offer: 'What was crude oil production in March 2025?' },
  );
  assert.equal(route('When was crude oil highest in 2025 as reported, like?'), undefined);
  assert.deepEqual(
    route('When was crude oil highest in 2025 as reported, like?', (left) => ({
      ...left,
      readsAnother: () => false,
    })),
    { offer: 'What was the highest month for crude oil production from January to December 2025?' },
  );
  // Two months to the exact path, and the four months from the one to the other to the model.
  assert.equal(route('Total up gas flared for March 2025 and for June 2025'), undefined);
  // "Total's" is a company. As a word for a sum, it would have a reading.
  const owned = "What was Total's gas production in 2025, like?";
  assert.equal(route(owned), undefined);
  assert.deepEqual(
    route(owned, (left) => ({
      ...left,
      figure: (id) => (word) => {
        const why = left.figure(id)(word);
        return (
          why && { obstacle: why.obstacle, ...(why.operation && { operation: why.operation }) }
        );
      },
    })),
    { offer: 'What was the total gross gas production from January to December 2025?' },
  );
});

test('the page shows every wording as one whole question to press', () => {
  // The page cuts a question at a colon or a quotation mark. The worker offers none that it would
  // cut, and no name of a figure has such a sign.
  const whole = new RegExp(`^${askedInText.source}$`, 'u');
  assert.match('What was gas flared in March 2025?', whole);
  assert.doesNotMatch('What was "gas flared" in March 2025?', whole);
  for (const [task, wording] of Object.entries(questions))
    for (const { measure } of ctx.measures.values()) {
      const question = wording(measureInText(measure), 'from January to December 2025');
      assert.deepEqual(questionsIn(`Did you mean: ${question}`), [question], task);
    }
});

/** What the exact path must work out for each request. A chart, a file and a briefing have links. */
const operations: Partial<Record<Task, Operation>> = {
  point: 'point',
  zero: 'point',
  change: 'compare',
  percent: 'compare',
  high: 'max',
  low: 'min',
  mean: 'mean',
  sum: 'sum',
};

test('the exact path answers every wording that may be offered, for every figure', () => {
  const unanswered: string[] = [];
  for (const { measure } of ctx.measures.values()) {
    const months = measure.months.filter(({ value }) => value !== null).map((m) => m.period);
    const [first, last] = [months.at(-6), months.at(-1)];
    assert.ok(first && last, measure.id);
    const name = measureInText(measure);
    for (const [task, wording] of Object.entries(questions) as [Task, typeof questions.point][]) {
      // The route asks for a total of volumes only.
      if (!wording || (task === 'sum' && measure.quantity !== 'volume')) continue;
      const single = task === 'point' || task === 'zero';
      const pair = task === 'change' || task === 'percent';
      const question = wording(
        name,
        single
          ? `in ${formatPeriod(last)}`
          : pair
            ? `in ${formatPeriod(first)} and ${formatPeriod(last)}`
            : `from ${fromTo(first, last)}`,
      );
      const reply = alone(question);
      const { query } = reply;
      const read = [...query.periods, ...(reply.coverage?.missing ?? [])].sort();
      const want = operations[task];
      const filter = `?s=${encodeURIComponent(measure.id)}&from=${first}&to=${last}`;
      const isAnswered =
        reply.kind === 'answer' &&
        query.intent === 'series' &&
        query.measures.join() === measure.id &&
        read[0] === (single ? last : first) &&
        read.at(-1) === last &&
        reply.citations.length > 0 &&
        (want
          ? query.operation === want
          : reply.links.some(({ href }) => href === '/api/series.csv' + filter));
      if (!isAnswered) unanswered.push(`${task} ${measure.id}`);
    }
  }
  // Of a share, the exact path works out the share of the totals, which is no mean of the months.
  // The route checks the calculation, so the average of a share is refused and not offered.
  assert.deepEqual(unanswered, [
    'mean condensate-share',
    'mean domestic-share',
    'mean gas-flared-share',
    'mean gas-utilised-share',
  ]);
});
