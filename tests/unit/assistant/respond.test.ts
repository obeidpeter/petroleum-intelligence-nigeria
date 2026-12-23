import assert from 'node:assert/strict';
import test from 'node:test';
import type { Draft, SeriesView } from '../../../src/assistant/contract.ts';
import { compare, mean, point, trend } from '../../../src/assistant/engine/index.ts';
import { DraftError, respond } from '../../../src/assistant/respond/index.ts';
import { inDisplayUnit, statOf, workingOf } from '../../../src/assistant/respond/blocks.ts';
import {
  changeText,
  figure,
  headline,
  listOf,
  lowerFirst,
  periodText,
  questionFor,
  resultText,
} from '../../../src/assistant/respond/words.ts';
import { periodRange } from '../../../src/shared/periods.ts';
import { largeContext } from '../../fixtures/assistant.ts';
import { makeView } from '../../fixtures/view.ts';

const view = (id: string) => largeContext.measures.get(id) as SeriesView;
const crude = view('crude');
const june = point(crude, '2026-06');

const good = (): Draft => ({
  kind: 'answer',
  title: 'Crude oil, June 2026',
  reading: 'Crude oil, June 2026.',
  query: {
    intent: 'series',
    operation: 'point',
    measures: ['crude'],
    periods: ['2026-06'],
    entities: [],
  },
  blocks: [statOf(crude.measure, june.points[0] as (typeof june.points)[0])],
  results: [june],
});
const send = (changes: Partial<Draft> = {}, corrections = [], notUsed: string[] = []) =>
  respond({ ...good(), ...changes }, { corrections, notUsed }, largeContext);
const plain = { ...good().query, measures: [], periods: [] };

test('an answer gets its sources, coverage and links from the calculations', () => {
  const response = send();
  assert.deepEqual(
    response.citations.map(({ id, title }) => [id, title]),
    [['statistics-002', 'Statistics report 002']],
  );
  assert.deepEqual(response.coverage, {
    text: 'June 2026 is published.',
    used: 1,
    expected: 1,
    missing: [],
  });
  assert.deepEqual(response.links, [
    { label: 'See crude oil only by month', href: '/explore?s=crude' },
  ]);
  assert.equal(response.interpretation, 'Crude oil, June 2026.');
  assert.equal(response.options, undefined);
});

test('coverage says what is missing, why, and what may still change', () => {
  const average = mean(crude, periodRange('2026-08', '2026-12'));
  const { coverage, blocks } = send({ results: [average] });
  assert.equal(
    coverage?.text,
    '3 of the 5 months asked for are published. November 2026 is not published yet. ' +
      'December 2026 is not published yet, because the month has not ended. ' +
      'The figures are provisional, so the source may still change them.',
  );
  assert.deepEqual(coverage?.missing, ['2026-11', '2026-12']);
  assert.deepEqual(blocks.at(-1), {
    type: 'text',
    label: 'Method',
    text: 'The average is weighted by the number of days in each month.',
  });
  const partly = send({ results: [mean(crude, periodRange('2026-07', '2026-09'))] });
  assert.match(partly.coverage?.text ?? '', /^All 3 months are published\. August and Sep/);
});

test('coverage of several measures says which one has the gap', () => {
  const months = ['2020-12', '2026-10'];
  const { coverage } = send({ results: [mean(crude, months), mean(view('gas'), months)] });
  assert.match(coverage?.text ?? '', /Crude oil only: .* start in January 2024/);
  assert.match(coverage?.text ?? '', /Gross gas production: .* start in January 2021/);
});

test('corrections and unused words are part of the interpretation', () => {
  const correction = { written: 'agust', read: 'August' };
  const { interpretation } = respond(
    good(),
    { corrections: [correction, correction], notUsed: ['Ade', 'by the way'] },
    largeContext,
  );
  assert.equal(
    interpretation,
    'Crude oil, June 2026. Read "agust" as August. Not used: "Ade" and "by the way".',
  );
});

test('a derived measure links to the series behind it, and cites their sources', () => {
  const share = point(view('condensate-share'), '2026-06');
  const { links, citations } = send({
    query: { ...good().query, measures: ['condensate-share'] },
    results: [share],
  });
  assert.deepEqual(
    links.map((link) => link.label),
    ['See oil and condensate by month', 'See crude oil only by month'],
  );
  assert.equal(citations.length, 2);
});

test('a draft that breaks a rule is refused', () => {
  const broken: [Partial<Draft>, RegExp][] = [
    [{ title: ' ' }, /needs a title/],
    [{ reading: 'Crude oil' }, /whole sentence/],
    [{ blocks: [] }, /needs content/],
    [{ results: [], cites: ['statistics-001'] }, /calculation behind it/],
    [{ results: [point(crude, '1999-12')] }, /calculation behind it/],
    [{ query: plain, results: [], links: [{ label: 'x', to: 'sources' }] }, /needs a source/],
    [{ query: plain, results: [], cites: ['statistics-001'] }, /needs a link/],
    [{ cites: ['nowhere'] }, /no source "nowhere"/],
    [{ query: { ...plain, measures: ['nothing'] } }, /no measure "nothing"/],
    [{ query: { ...plain, periods: ['June'] } }, /not a month/],
    [{ query: { ...plain, topic: 'nothing' } }, /no topic "nothing"/],
    [{ links: [{ label: 'x', to: 'map/nothing' }] }, /leads nowhere/],
    [{ links: [{ label: 'x', to: 'nothing' }] }, /leads nowhere/],
    [{ options: [] }, /only a question back/],
    [{ kind: 'clarify' }, /two questions/],
    [
      { kind: 'clarify', options: ['a', 'b'].map((label) => ({ label, question: 'Same?' })) },
      /two questions/,
    ],
  ];
  for (const [changes, message] of broken)
    assert.throws(
      () => send(changes),
      (error) => error instanceof DraftError && message.test(error.message),
      String(message),
    );
});

test('links to records and to other sites are allowed', () => {
  const links = ['map/asset-001', 'https://agency.example/x', 'glossary/term-001', 'explore/gas'];
  assert.equal(send({ links: links.map((to) => ({ label: to, to })) }).links.length, 5);
});

test('a refusal always leads somewhere', () => {
  const { links, citations } = send({ kind: 'not_covered', query: plain, results: [], blocks: [] });
  assert.deepEqual(links, [{ label: 'See the sources', href: '/sources' }]);
  assert.deepEqual(citations, []);
});

test('words for lists, figures and periods', () => {
  assert.deepEqual(
    [listOf([]), listOf(['a']), listOf(['a', 'b']), listOf(['a', 'b', 'c'], 'or')],
    ['', 'a', 'a and b', 'a, b or c'],
  );
  assert.deepEqual(
    ['Gross gas production', 'LPG supply', 'Bonny Light price', 'Crude oil only', 'Petrol'].map(
      lowerFirst,
    ),
    ['gross gas production', 'LPG supply', 'Bonny Light price', 'crude oil only', 'petrol'],
  );
  assert.equal(figure(1687.71, 'kb/d', 2), '1,687.71 kb/d');
  assert.equal(figure(12.345, '%', 1), '12.3%');
  assert.equal(headline('crude oil', 'June 2026'), 'Crude oil, June 2026');
  assert.throws(() => resultText(point(crude, '1999-12')), RangeError);
  const span = periodRange('2026-01', '2026-03');
  assert.equal(
    periodText({ form: 'latest' }, ['2026-10'], crude),
    'October 2026, the latest published month',
  );
  assert.equal(
    periodText({ form: 'span', from: '2026-01', to: '2026-03', label: 'Q1 2026' }, span, crude),
    'Q1 2026 (January to March 2026)',
  );
  assert.equal(
    periodText(undefined, periodRange('2024-01', '2026-10'), crude),
    'January 2024 to October 2026, every month on this site',
  );
  assert.equal(
    questionFor(crude.measure, '2026-06'),
    'What is the figure for crude oil only in June 2026?',
  );
});

test('a change names its direction and its size', () => {
  const rate = makeView('rate', 'kb/d', '2025-01', [100, 150, 150]);
  assert.equal(changeText(trend(rate, ['2025-01', '2025-02'])), 'up 50 kb/d (50.00%)');
  assert.equal(
    changeText(compare(point(rate, '2025-02'), point(rate, '2025-01'))),
    'down 50 kb/d (33.33%)',
  );
  assert.equal(changeText(trend(rate, ['2025-02', '2025-03'])), 'unchanged');
  const share = makeView('share', '%', '2025-01', [10, 12]);
  assert.equal(changeText(trend(share, share.months)), 'up 2 percentage points');
});

test('a figure is shown in the headline unit, and a derived one with its working', () => {
  const [gas] = point(view('gas'), '2026-06').points;
  const daily = Number(((gas?.value ?? 0) / 30 / 1000).toFixed(3));
  assert.deepEqual(inDisplayUnit(view('gas').measure, gas as NonNullable<typeof gas>), [
    {
      type: 'calc',
      label: 'In Bscf/d',
      text: `Divided by the days in June 2026, this is ${daily.toFixed(3)} Bscf/d.`,
      value: daily,
      unit: 'Bscf/d',
    },
  ]);
  assert.deepEqual(inDisplayUnit(crude.measure, june.points[0] as (typeof june.points)[0]), []);
  const [working] = workingOf(view('condensate').measure, '2026-06', largeContext);
  assert.match(
    working?.type === 'text' ? working.text : '',
    /It is oil and condensate \([\d,.]+ kb\/d\) minus crude oil only \([\d,.]+ kb\/d\)\.$/,
  );
  assert.deepEqual(workingOf(crude.measure, '2026-06', largeContext), []);
});
