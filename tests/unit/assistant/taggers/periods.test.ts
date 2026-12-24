import assert from 'node:assert/strict';
import test from 'node:test';
import type { PeriodValue, Span } from '../../../../src/assistant/contract.ts';
import { answer } from '../../../../src/assistant/index.ts';
import {
  largeContext,
  largeData,
  realContext,
  tagged,
  today,
} from '../../../fixtures/assistant.ts';
import { leftToTheCount, phrases } from './periods.phrases.ts';

/** The notation of periods.phrases.ts for a value. */
function written(value: PeriodValue): string {
  switch (value.form) {
    case 'month':
      return value.month;
    case 'before-latest':
      return `latest-${value.months}`;
    case 'span':
      return `${value.from}..${value.to}`;
    case 'last':
      return `last ${value.count}`;
    case 'unread':
      return value.finer ? `part ${value.month ?? ''}`.trim() : 'unread';
    default:
      return value.form;
  }
}

interface Expected {
  question: string;
  spans: { words: string; value: string; label?: string }[];
}

function parse(line: string): Expected {
  const [, marked, meanings] = /^(.*?) =(?: (.*))?$/.exec(line) as RegExpExecArray;
  const words: string[] = [];
  for (const [, own = ''] of (marked as string).matchAll(/\[([^\]]+)\]/g))
    if (own.startsWith('+')) words.push(`${words.pop() ?? ''} ${own.slice(1)}`);
    else words.push(own);
  const spans = (meanings ?? '').split(', ').filter(Boolean);
  assert.equal(words.length, spans.length, `as many meanings as brackets: ${line}`);
  return {
    question: (marked as string).replace(/\[\+?|\]/g, ''),
    spans: spans.map((text, index) => {
      const [, value = '', label] = /^(.*?)(?: "(.*)")?$/.exec(text) as RegExpExecArray;
      return {
        words: words[index] as string,
        value: /^\d{4}$/.test(value) ? `${value}-01..${value}-12` : value,
        ...(label ? { label } : {}),
      };
    }),
  };
}

const read = (text: string, context = largeContext) => tagged(text, 'period', context);
/** What is read on another day than 23 December 2026. */
const on = (now: string, text: string) =>
  read(text, { ...largeContext, now }).map(({ value }) => written(value));

const shown = ({ surface, value }: Span<'period'>, withLabel: boolean) => ({
  words: surface.replace(/^[(]|[)?!]$/g, ''),
  value: written(value),
  ...(withLabel && value.form === 'span' && value.label ? { label: value.label } : {}),
});

const linesOf = (text: string) => text.split('\n').flatMap((line) => line.trim() || []);

for (const [title, lines] of Object.entries(phrases))
  test(`phrases: ${title}`, () => {
    const wrong = linesOf(lines).flatMap((line) => {
      const { question, spans } = parse(line);
      const found = read(question).map((span, index) => shown(span, !!spans[index]?.label));
      return JSON.stringify(found) === JSON.stringify(spans) ? [] : [{ question, spans, found }];
    });
    assert.deepEqual(
      wrong.map(({ question, found }) => [question, ...found.map((it) => JSON.stringify(it))]),
      [],
    );
  });

const questions = Object.values(phrases).flatMap((lines) =>
  linesOf(lines).map((line) => parse(line).question),
);

test('what is measured does not matter, nor do capitals', () => {
  const valuesIn = (text: string) => read(text).map(({ value }) => value);
  const plain = questions.filter((text) =>
    /\boil\b(?! (production|figures?|months?|workers))/.test(text),
  );
  assert.ok(plain.length > 300, `${plain.length} questions`);
  const wrong = plain.filter((text) =>
    ['crude oil production', 'gas production', 'gross gas'].some(
      (name) =>
        JSON.stringify(valuesIn(text.replace(/\boil\b/g, name))) !== JSON.stringify(valuesIn(text)),
    ),
  );
  assert.deepEqual(wrong, []);
  for (const text of ['OIL IN JUNE 2026', 'Oil In June 2026', 'oil in JUNE 2026?!'])
    assert.deepEqual(on(today, text), ['2026-06'], text);
});

test('the figures of the site change nothing about the months', () => {
  for (const text of questions)
    assert.deepEqual(
      read(text, realContext).map(({ value }) => value),
      read(text).map(({ value }) => value),
      text,
    );
});

test('where time is left to the count of the words, no figure is given', () => {
  for (const question of linesOf(leftToTheCount)) {
    const response = answer(largeData, question, { now: today });
    assert.notEqual(response.kind, 'answer', question);
    assert.doesNotMatch(JSON.stringify(response), /kb\/d/, question);
  }
});

test('months count from the day of the question', () => {
  const cases: Record<string, Record<string, string[]>> = {
    '2027-01-05': {
      'oil last month': ['2026-12'],
      'oil this month': ['2027-01'],
      'oil two months ago': ['2026-11'],
      'oil in the month before last': ['2026-11'],
      'oil in December': ['2026-12'],
      'oil in January': ['2026-01'],
      'oil in November, December and January': ['2025-11', '2025-12', '2026-01'],
      'oil last quarter': ['2026-10..2026-12'],
      'oil this quarter': ['2027-01..2027-03'],
      'oil last year': ['2026-01..2026-12'],
      'oil this year': ['2027-01..2027-12'],
      // Of this year there is only the month that is running.
      'oil so far this year': ['2027-01'],
      'oil next January': ['2028-01'],
      'oil this January': ['2027-01'],
      'is the January oil figure out yet': ['2027-01'],
      'oil from October to last month': ['2026-10..2026-12'],
      'oil on 5 January': ['part 2027-01'],
      'oil on 5 December': ['part 2026-12'],
    },
    '2027-02-10': {
      'oil in January compared with December': ['2027-01', '2026-12'],
      'oil in December and January': ['2026-12', '2027-01'],
      'oil in January and December': ['2026-01', '2026-12'],
      'oil year to date': ['2027-01'],
      'oil from December to January': ['2026-12..2027-01'],
      'oil in December versus last month': ['2026-12', '2027-01'],
    },
    '2026-07-10': {
      'oil in June': ['2026-06'],
      'oil in July': ['2025-07'],
      'oil in August': ['2025-08'],
      'oil in Q2': ['2026-04..2026-06'],
      'oil in Q3': ['2025-07..2025-09'],
      'oil in the first half': ['2026-01..2026-06'],
      'oil in the second half': ['2025-07..2025-12'],
      'oil last quarter': ['2026-04..2026-06'],
      'oil in the last two quarters': ['2026-01..2026-06'],
      'oil so far this year': ['2026-01..2026-06'],
      'oil in June and August': ['2025-06', '2025-08'],
      'oil next December': ['2026-12'],
      'oil last December': ['2025-12'],
    },
    '2027-03-31': {
      'oil last month': ['2027-02'],
      'oil a month ago': ['2027-02'],
      'oil in February': ['2027-02'],
      'oil in March': ['2026-03'],
      'oil since January': ['2027-01..latest'],
      'oil from November to February': ['2026-11..2027-02'],
    },
  };
  for (const [now, expected] of Object.entries(cases))
    for (const [text, values] of Object.entries(expected))
      assert.deepEqual(on(now, text), values, `${text}, on ${now}`);
});

test('a period says what else is known about it', () => {
  const valueOf = (text: string) => read(text)[0]?.value;
  assert.deepEqual(valueOf('oil last month'), {
    form: 'month',
    month: '2026-11',
    relative: true,
  });
  assert.deepEqual(valueOf('oil in November'), { form: 'month', month: '2026-11' });
  const span = (from: string, to: string, label?: string) => ({
    form: 'span',
    from,
    to,
    ...(label ? { label } : {}),
  });
  assert.deepEqual(valueOf('oil from Q1 to Q3 2026'), {
    ...span('2026-01', '2026-09'),
    ends: [span('2026-01', '2026-03', 'Q1 2026'), span('2026-07', '2026-09', 'Q3 2026')],
  });
  assert.deepEqual(valueOf('oil from June to August 2026'), {
    ...span('2026-06', '2026-08'),
    ends: [
      { form: 'month', month: '2026-06' },
      { form: 'month', month: '2026-08' },
    ],
  });
  // A year and a month are not equally long, and so nothing can be worked out between them.
  assert.deepEqual(valueOf('oil from 2025 to June 2026'), span('2025-01', '2026-06'));
  assert.deepEqual(valueOf('oil since June'), span('2026-06', 'latest'));
});

test('no question is too long or too strange', () => {
  const pieces = [
    ...['may ', 'march ', 'June ', '2026 ', '1 ', '1/', '2026-', 'Q1 ', '99 ', 'the ', '- ', "'"],
    ...['from may to ', 'between June and ', 'in the last year ', 'first and ', 'months ago '],
    ...['same period last year ', 'until the end of ', 'so far this year ', '1000 years ago '],
    ...['next 300 months ', 'before January 2000 ', 'after December 2099 ', '30 February 0000 '],
  ];
  const long = (piece: string) => piece.repeat(420).slice(0, 420);
  for (const [index, piece] of pieces.entries())
    for (const text of [piece, long(piece), long(piece + pieces[(index + 7) % pieces.length])])
      assert.doesNotThrow(() => read(`oil ${text}`), text.slice(0, 60));
});
