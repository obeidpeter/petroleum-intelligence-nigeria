import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  Block,
  Calculation,
  Draft,
  DraftBlock,
  SeriesView,
} from '../../../src/assistant/contract.ts';
import {
  compare,
  newest,
  mean,
  point,
  rank,
  trend,
  viewIn,
} from '../../../src/assistant/engine/index.ts';
import { contextFor, readAndTag } from '../../../src/assistant/pipeline.ts';
import { coverageOf } from '../../../src/assistant/respond/coverage.ts';
import { DraftError, respond } from '../../../src/assistant/respond/index.ts';
import { linksToNamed, linkToRecord } from '../../../src/assistant/respond/links.ts';
import {
  inDisplayUnit,
  monthsTable,
  placesTable,
  statOf,
  viewsTable,
  statsOf,
  sentencesBlock,
  workingOf,
  workingsOf,
} from '../../../src/assistant/respond/blocks.ts';
import {
  changeQuestionFor,
  changeText,
  figure,
  fromTo,
  headline,
  isOrAre,
  listOf,
  lowerFirst,
  monthText,
  measureInText,
  nameInText,
  operationHeadline,
  periodText,
  periodsText,
  placeText,
  questionFor,
  recordHeadline,
  textOf,
  sayResult,
  sentencesOf,
  stateText,
} from '../../../src/assistant/respond/words.ts';
import type { Measure } from '../../../src/shared/measures.ts';
import { periodRange } from '../../../src/shared/periods.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { largeContext, largeData, realContext, today } from '../../fixtures/assistant.ts';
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
  const both = coverageOf([mean(crude, months), mean(view('gas'), months)], largeContext);
  assert.match(both.text, /Crude oil only: .* start in January 2024/);
  assert.match(both.text, /Gross gas production: .* start in January 2021/);
  assert.deepEqual([both.used, both.expected, both.missing], [2, 4, ['2020-12']]);

  // One measure can have a month that the other one still waits for.
  const slow = makeView('volume', 'MMSCF', '2026-01', [1, 2, 3], 'slow');
  const fast = makeView('volume', 'MMSCF', '2026-01', [1, 2, 3, 4], 'fast');
  const context = {
    ...largeContext,
    measures: new Map([slow, fast].map((item) => [item.measure.id, item])),
  };
  const april = coverageOf([point(slow, '2026-04'), point(fast, '2026-04')], context);
  assert.equal(
    april.text,
    'Test slow: April 2026 is not published yet. Test fast: April 2026 is published.',
  );
  assert.deepEqual([april.used, april.expected, april.missing], [1, 2, ['2026-04']]);
  // Where they agree, it is said once.
  const march = coverageOf([point(slow, '2026-03'), point(fast, '2026-03')], context);
  assert.equal(march.text, 'March 2026 is published.');
  assert.deepEqual([march.used, march.expected], [2, 2]);
});

test('coverage of a derived measure gives the reasons of its parts', () => {
  const months = ['2026-11', '2026-12'];
  const { text } = coverageOf([mean(view('condensate'), months)], largeContext);
  assert.equal(
    text,
    'None of the 2 months asked for are published. November 2026 is not published yet. ' +
      'December 2026 is not published yet, because the month has not ended.',
  );
  const early = coverageOf([point(view('condensate-share'), '2023-12')], largeContext);
  assert.match(early.text, /start in January 2024, so there are none for December 2023/);
});

/** The large data, where crude oil has notes, a revision and a method. */
const withNotes = contextFor(
  {
    ...largeData,
    series: largeData.series.map((series): Entity.Series => {
      if (series.id !== 'crude') return series;
      return {
        ...series,
        method: 'Added up from daily reports.',
        observations: series.observations.map((item) => {
          if (item.period === '2026-05')
            return { ...item, status: 'revised', revisionNote: 'Was lower at first.' };
          return /2026-0[67]/.test(item.period) ? { ...item, note: 'One terminal shut.' } : item;
        }),
      };
    }),
  },
  today,
);

test('notes on months and the method of a series are added to every answer', () => {
  const months = periodRange('2026-04', '2026-07');
  const own = withNotes.measures.get('crude') as SeriesView;
  const label = (blocks: readonly Block[], name: string) =>
    blocks.flatMap((block) => (block.type === 'text' && block.label === name ? block.text : []));
  const run = (results: Draft['results']) =>
    respond(
      { ...good(), blocks: [{ type: 'text', label: 'x', text: 'y' }], results: results ?? [] },
      { corrections: [], notUsed: [] },
      withNotes,
    ).blocks;
  const blocks = run([mean(own, months)]);
  assert.deepEqual(label(blocks, 'Notes'), ['June and July 2026: One terminal shut.']);
  assert.deepEqual(label(blocks, 'Revisions'), ['May 2026: Was lower at first.']);
  assert.deepEqual(label(blocks, 'Method'), [
    'Added up from daily reports. The average is weighted by the number of days in each month.',
  ]);
  // Only the months in the answer count, and a derived measure has the method of its parts.
  assert.deepEqual(label(run([point(own, '2026-04')]), 'Notes'), []);
  const share = withNotes.measures.get('condensate-share') as SeriesView;
  assert.deepEqual(label(run([point(share, '2026-04')]), 'Method'), [
    'Added up from daily reports.',
  ]);
  // The highest month is one of them. The notes on the others are only counted.
  const shut = (result: Calculation) => label(run([result]), 'Notes');
  assert.deepEqual(shut({ ...mean(own, months), months: ['2026-07'] }), [
    'June and July 2026: One terminal shut.',
  ]);
  assert.deepEqual(shut({ ...mean(own, months), months: ['2026-04'] }), [
    'There is one note on the other months.',
  ]);
  // What the reply has said itself is not said again.
  const said = (block: DraftBlock) =>
    respond(
      { ...good(), blocks: [block], results: [mean(own, months)] },
      { corrections: [], notUsed: [] },
      withNotes,
    ).blocks;
  const shutIn = {
    type: 'text',
    label: 'Why',
    text: 'One terminal shut. It is open again.',
  } as const;
  assert.deepEqual(label(said(shutIn), 'Notes'), []);
  const items = [{ text: 'May 2026: 1.00 kb/d. Was lower at first.' }];
  const inList = said({ type: 'list', label: 'Months', items });
  assert.deepEqual(label(inList, 'Revisions'), []);
  assert.equal(label(inList, 'Notes').length, 1);
  // With several measures, each note says whose it is.
  const gas = withNotes.measures.get('gas') as SeriesView;
  assert.deepEqual(label(run([point(own, '2026-06'), point(gas, '2026-06')]), 'Notes'), [
    'Crude oil only, June 2026: One terminal shut.',
  ]);
});

test('the names of measures, states and times in a sentence', () => {
  const nameOf = (id: string) => measureInText(realContext.measures.get(id)?.measure as Measure);
  // "Crude oil fell" could be about its price, so the name says what is measured.
  assert.equal(nameOf('crude'), 'crude oil production');
  assert.equal(nameOf('combined'), 'oil and condensate production');
  assert.equal(nameOf('domestic'), 'domestic gas sales');
  assert.equal(nameOf('petrol-stock-days'), 'petrol stock');
  assert.equal(nameOf('price-crude'), 'Bonny Light price');
  assert.equal(nameOf('rigs-active'), 'active rigs');
  assert.equal(nameOf('condensate-share'), 'condensate share');
  assert.equal(stateText('Rivers'), 'Rivers State');
  assert.equal(stateText('Federal Capital Territory'), 'Federal Capital Territory');
  // "0.5 kb/d" and "No. 3" are no ends of a sentence, and a capital is no start without a stop.
  assert.deepEqual(sentencesOf('JODI is within 0.5 kb/d. The cause was not found.'), [
    'JODI is within 0.5 kb/d.',
    'The cause was not found.',
  ]);
  assert.deepEqual(sentencesOf('NUPRC gives no reason'), ['NUPRC gives no reason']);
  assert.equal(fromTo('2026-06', '2026-08'), 'June to August 2026');
  assert.equal(fromTo('2025-12', '2026-01'), 'December 2025 to January 2026');
});

test('the records that a question names are linked, at most four', () => {
  const linked = (text: string) =>
    linksToNamed(readAndTag(text, realContext), realContext).map(({ to }) => to);
  const all = linked('Did Bonga in Rivers produce more than Agbami?');
  assert.ok(all.some((to) => to.endsWith('/bonga')) && all.some((to) => to.endsWith('/rivers')));
  assert.deepEqual(linked('Bonga, Bonga and Bonga').length, 1);
  assert.ok(linked('Bonga, Agbami, Egina, Akpo, Erha and Usan').length <= 4);
  assert.deepEqual(linked('How are you?'), []);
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
  const cites = [{ source: 'statistics-001' }];
  const table = (...rows: string[][]): Partial<Draft> => ({
    blocks: [{ type: 'table', label: 'Fees', columns: [{ label: 'Fee' }], rows }],
  });
  const broken: [Partial<Draft>, RegExp][] = [
    [{ title: ' ' }, /needs a title/],
    [{ reading: 'Crude oil' }, /whole sentence/],
    [{ blocks: [] }, /needs content/],
    [{ results: [], cites }, /calculation behind it/],
    [{ results: [point(crude, '1999-12')] }, /calculation behind it/],
    [{ query: plain, results: [], links: [{ label: 'x', to: 'sources' }] }, /needs a source/],
    [{ query: plain, results: [], cites }, /needs a link/],
    [{ cites: [{ source: 'nowhere' }] }, /no source "nowhere"/],
    [{ query: { ...plain, measures: ['nothing'] } }, /no measure "nothing"/],
    [{ query: { ...plain, periods: ['June'] } }, /not a month/],
    [{ query: { ...plain, topic: 'nothing' } }, /no topic "nothing"/],
    [{ query: { ...plain, entities: ['asset/nothing'] } }, /no record "asset\/nothing"/],
    // The kind belongs to it, because records of two kinds may share an id.
    [{ query: { ...plain, entities: ['asset-001'] } }, /no record "asset-001"/],
    [{ links: [{ label: 'x', to: 'map/nothing' }] }, /leads nowhere/],
    [{ links: [{ label: 'x', to: 'nothing' }] }, /leads nowhere/],
    [
      { blocks: [{ type: 'list', label: 'x', items: [{ text: 'x', to: '#map' }] }] },
      /"#map" leads nowhere/,
    ],
    [table(['a'], ['a', 'b']), /a row of "Fees" has 2 cells for 1 columns/],
    [{ options: [] }, /only a question back/],
    [{ kind: 'clarify' }, /two questions/],
    [
      { kind: 'clarify', options: ['a', 'b'].map((label) => ({ label, question: 'Same?' })) },
      /two questions/,
    ],
    [{ kind: 'not_covered', query: plain, results: [], blocks: [] }, /says why, or a topic/],
  ];
  for (const [changes, message] of broken)
    assert.throws(
      () => send(changes),
      (error) => error instanceof DraftError && message.test(error.message),
      String(message),
    );
});

test('entities of every kind are known by kind and id', () => {
  const [body] = largeContext.lexicon.bodies.keys();
  const entities = ['asset/asset-001', 'state/rivers', `body/${body}`, 'term/term-001'];
  assert.deepEqual(send({ query: { ...good().query, entities } }).query.entities, entities);
});

test('a source is cited once, with every place in it that the records name', () => {
  const { citations } = send({
    cites: [
      { source: 'statistics-003', locator: 'section 4' },
      { source: 'statistics-002' },
      { source: 'statistics-003', locator: 'section 9' },
      { source: 'statistics-003', locator: 'section 4' },
    ],
  });
  assert.deepEqual(
    citations.map(({ id, locators }) => [id, locators]),
    [
      ['statistics-002', undefined],
      ['statistics-003', ['section 4', 'section 9']],
    ],
  );
});

test('links in a list are written like all links in data/, and converted', () => {
  const items = [
    { text: 'Field', to: 'map/asset-001' },
    { text: 'Site', to: 'https://a.example' },
  ];
  const { blocks } = send({
    blocks: [{ type: 'list', label: 'x', items: [...items, { text: 'z' }] }],
  });
  assert.deepEqual(blocks[0], {
    type: 'list',
    label: 'x',
    items: [
      { text: 'Field', href: '/map?asset=asset-001' },
      { text: 'Site', href: 'https://a.example' },
      { text: 'z' },
    ],
  });
});

test('links to records and to other sites are allowed', () => {
  const links = ['map/asset-001', 'https://agency.example/x', 'glossary/term-001', 'explore/gas'];
  assert.equal(send({ links: links.map((to) => ({ label: to, to })) }).links.length, 5);
});

test('a refusal always leads somewhere', () => {
  const { links, citations } = send({
    kind: 'not_covered',
    query: plain,
    results: [],
    blocks: [{ type: 'text', label: 'Why', text: 'It is not here.' }],
  });
  assert.deepEqual(links, [{ label: 'See the sources', href: '/sources' }]);
  assert.deepEqual(citations, []);
});

test('words for lists, figures and periods', () => {
  assert.deepEqual(
    [listOf([]), listOf(['a']), listOf(['a', 'b']), listOf(['a', 'b', 'c'], 'or')],
    ['', 'a', 'a and b', 'a, b or c'],
  );
  // Without the comma it could be a list of three.
  assert.equal(listOf(['oil and condensate', 'gross gas']), 'oil and condensate, and gross gas');
  const names = [
    ['Gross gas', 'gross gas'],
    ['LPG supply', 'LPG supply'],
    ['Bonny Light price', 'Bonny Light price'],
    ['Crude oil', 'crude oil'],
    ['Petrol', 'petrol'],
    ['Non-associated gas', 'non-associated gas'],
    ['Domestic LPG', 'domestic LPG'],
  ];
  for (const [shortName = '', inText] of names) assert.equal(nameInText({ shortName }), inText);
  for (const name of ['petrol imports', 'gas exports', 'active rigs', 'domestic gas sales'])
    assert.equal(isOrAre(name), 'are', name);
  for (const name of ['crude oil', 'gross gas', 'petrol stock', 'gas to power', 'LPG supply'])
    assert.equal(isOrAre(name), 'is', name);
  assert.deepEqual(
    ['Mining lease', 'LPG refilling plant', 'National Data Repository', 'Gas', ''].map(lowerFirst),
    ['mining lease', 'LPG refilling plant', 'National Data Repository', 'gas', ''],
  );
  assert.equal(figure(1687.71, 'kb/d', 2), '1,687.71 kb/d');
  assert.equal(figure(12.345, '%', 1), '12.3%');
  assert.equal(figure(87.9, 'US$/barrel', 2), 'US$87.90 a barrel');
  assert.equal(figure(-1234.5, 'US$', 2), '-US$1,234.50');
  assert.equal(headline('crude oil', 'June 2026'), 'Crude oil, June 2026');
  assert.equal(
    monthText({ unit: 'kb/d', digits: 2 }, { month: '2026-06', value: 1735.4 }),
    '1,735.40 kb/d in June 2026',
  );
  assert.deepEqual(
    [1, 2, 10, 11, 12, 21, 23, 112].map((place) => placeText(place, 'lowest')),
    [
      'lowest',
      'second lowest',
      'tenth lowest',
      '11th lowest',
      '12th lowest',
      '21st lowest',
      '23rd lowest',
      '112th lowest',
    ],
  );
  assert.throws(() => textOf(point(crude, '1999-12')), RangeError);
  assert.equal(
    operationHeadline('mean', [crude.measure, view('gas-flared').measure], 'January to June 2026'),
    'Average crude oil only and gas flared, January to June 2026',
  );
  assert.equal(recordHeadline('Bonga field', 'map record'), 'Bonga field, map record');
  assert.equal(
    recordHeadline('LPG distribution', 'business route', 'permits'),
    'LPG distribution, business route: permits',
  );
  const span = periodRange('2026-01', '2026-03');
  assert.equal(
    periodText({ form: 'latest' }, ['2026-10'], crude),
    'October 2026, the latest published month',
  );
  assert.equal(
    periodText({ form: 'before-latest', months: 1 }, ['2026-09'], crude),
    'September 2026, the month before the latest published one',
  );
  assert.equal(
    periodText({ form: 'before-latest', months: 12 }, ['2025-10'], crude),
    'October 2025',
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
    periodText({ form: 'all' }, periodRange('2024-01', '2026-10'), crude),
    'January 2024 to October 2026, every month on this site',
  );
  assert.equal(
    periodsText(
      [
        { form: 'span', from: '2026-01', to: '2026-03', label: 'Q1 2026' },
        { form: 'month', month: '2026-05' },
      ],
      [{ form: 'month', month: '2026-02' }],
      crude,
    ),
    'Q1 2026 (January to March 2026) and May 2026 without February 2026',
  );
  assert.equal(
    periodsText(
      [
        { form: 'month', month: '2026-05' },
        { form: 'month', month: '2026-06' },
      ],
      [],
      crude,
    ),
    'May and June 2026',
  );
  assert.equal(
    questionFor(crude.measure, '2026-06'),
    'What is the figure for crude oil only in June 2026?',
  );
  assert.equal(
    changeQuestionFor(crude.measure, '2026-06'),
    'How did crude oil only change in June 2026?',
  );
  assert.equal(
    changeQuestionFor(crude.measure, '2026-06', 'year-before'),
    'What was the year-on-year change in crude oil only for June 2026?',
  );
});

test('a label inside a sentence starts small, unless it is an abbreviation', () => {
  assert.equal(lowerFirst('Oil or gas field'), 'oil or gas field');
  assert.equal(lowerFirst('LNG plant'), 'LNG plant');
  assert.equal(lowerFirst(''), '');
});

test('a block has the sentences that there are, and none is no block', () => {
  assert.deepEqual(sentencesBlock('Note', 'It is planned.', undefined, false, 'It is offshore.'), {
    type: 'text',
    label: 'Note',
    text: 'It is planned. It is offshore.',
  });
  assert.ok(!sentencesBlock('Note', undefined, '', false));
});

test('a change names its direction and its size', () => {
  const rate = makeView('rate', 'kb/d', '2025-01', [100, 150, 150]);
  assert.equal(changeText(trend(rate, ['2025-01', '2025-02'])), 'up 50 kb/d (50.00%)');
  assert.equal(
    changeText(compare(point(rate, '2025-02'), point(rate, '2025-01'))),
    'down 50 kb/d (33.33%)',
  );
  assert.equal(
    changeText(trend(rate, ['2025-01', '2025-02']), { percentFirst: true }),
    'up 50.00% (50 kb/d)',
  );
  assert.equal(changeText(trend(rate, ['2025-02', '2025-03'])), 'unchanged');
  const rigs = makeView('count', 'rigs', '2025-01', [20, 19]);
  assert.equal(changeText(trend(rigs, rigs.months)), 'down 1 rig (5.00%)');
  // A month that is missing is no mistake, so the sentence says why there is no result.
  const gap = compare(point(rate, '2025-02'), point(rate, '2025-09'));
  assert.throws(() => changeText(gap), RangeError);
  assert.equal(sayResult(gap, changeText), gap.refusal);
  assert.equal(sayResult(newest(rate)), '150 kb/d');
  const share = makeView('share', '%', '2025-01', [10, 12]);
  assert.equal(changeText(trend(share, share.months)), 'up 2 percentage points');
});

test('a figure is shown in the headline unit, and a derived one with its working', () => {
  const [gas] = point(view('gas'), '2026-06').points;
  const daily = Number(((gas?.value ?? 0) / 30 / 1000).toFixed(3));
  assert.deepEqual(inDisplayUnit(view('gas').measure, gas as NonNullable<typeof gas>), [
    {
      type: 'calc',
      label: 'In billion cubic feet a day',
      text: `Divided by the days in June 2026, this is ${daily.toFixed(3)} billion cubic feet a day.`,
      value: daily,
      unit: 'billion cubic feet a day',
      digits: 3,
    },
  ]);
  assert.deepEqual(inDisplayUnit(crude.measure, june.points[0] as (typeof june.points)[0]), []);
  const [working] = workingOf(view('condensate').measure, '2026-06', largeContext);
  assert.match(
    working?.type === 'text' ? working.text : '',
    /It is oil and condensate \([\d,.]+ kb\/d\) minus crude oil only \([\d,.]+ kb\/d\)\.$/,
  );
  assert.deepEqual(workingOf(crude.measure, '2026-06', largeContext), []);

  const months = ['2026-05', '2026-06'];
  const condensate = view('condensate');
  const workings = workingsOf(condensate, months, largeContext);
  assert.deepEqual(
    workings.map(({ label }) => label),
    ['How May 2026 is worked out', 'How June 2026 is worked out'],
  );
  // The parts are in the unit of the source, and would not fit a figure in another one.
  const converted = viewIn(condensate, 'barrels a day') as SeriesView;
  assert.deepEqual(workingsOf(converted, months, largeContext), []);
});

test('several months are several figures, without those that are missing', () => {
  assert.deepEqual(statsOf(crude, ['2026-06', '2026-11']), [
    statOf(crude.measure, june.points[0] as (typeof june.points)[0]),
  ]);
});

test('a name in a sentence begins small, unless it is a proper name', () => {
  const written = (shortName: string) => nameInText({ shortName });
  assert.equal(written('Gross gas'), 'gross gas');
  assert.equal(written('Non-associated gas'), 'non-associated gas');
  assert.equal(written('Bonny Light price'), 'Bonny Light price');
  assert.equal(written('LPG supply'), 'LPG supply');
});

test('a table of months has a column for each measure, and gaps stay empty', () => {
  const months = ['2026-10', '2026-11'];
  const table = monthsTable(
    'By month',
    [mean(crude, months), mean(view('gas'), months)],
    largeContext,
  );
  assert.deepEqual(table, {
    type: 'table',
    label: 'By month',
    columns: [
      { label: 'Month', kind: 'month' },
      { label: 'Crude oil only', kind: 'number', unit: 'kb/d', digits: 2 },
      { label: 'Gross gas production', kind: 'number', unit: 'MMSCF', digits: 2 },
    ],
    rows: [
      ['2026-10', crude.points.get('2026-10')?.value, view('gas').points.get('2026-10')?.value],
      ['2026-11', null, null],
    ],
  });
});

test('months in order of size share a place when they are equal', () => {
  const rigs = makeView('count', 'rigs', '2025-01', [40, 43, 41, 43]);
  const table = placesTable('In order', rigs.measure, rank(rigs, rigs.months, 3, 'highest').ranked);
  assert.equal(table.type, 'table');
  assert.deepEqual(table.type === 'table' && table.rows, [
    [1, '2025-02', 43],
    [1, '2025-04', 43],
    [3, '2025-03', 41],
  ]);
});

test('a table of months can show a measure in another unit next to the published one', () => {
  const converted = viewIn(crude, 'barrels a day') as SeriesView;
  const table = viewsTable('By month', [converted, crude], ['2026-06', '2026-06', '2026-05']);
  assert.ok(table.type === 'table');
  assert.deepEqual(
    table.columns.map((column) => column.unit),
    [undefined, 'barrels a day', 'kb/d'],
  );
  const [may, only] = ['2026-05', '2026-06'].map((month) => crude.points.get(month)?.value ?? 0);
  assert.deepEqual(
    table.rows.map(([month, barrels, published]) => [
      month,
      Math.round(Number(barrels)),
      published,
    ]),
    [
      ['2026-05', Math.round((may as number) * 1000), may],
      ['2026-06', Math.round((only as number) * 1000), only],
    ],
  );
});

test('every kind of record that has a page can be linked to by its name', () => {
  const links = [
    linkToRecord('asset', 'asset-001', largeContext),
    linkToRecord('term', 'term-001', largeContext),
    linkToRecord('measure', 'gas', largeContext),
    linkToRecord('asset', 'nothing', largeContext),
  ];
  assert.deepEqual(links, [
    { label: 'See the map record "Abadara field"', to: 'map/asset-001' },
    { label: 'See the glossary term "royalty plan"', to: 'glossary/term-001' },
    { label: 'See gross gas production by month', to: 'explore/gas' },
    undefined,
  ]);
});
