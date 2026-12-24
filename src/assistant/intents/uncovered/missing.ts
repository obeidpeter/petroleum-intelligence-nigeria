// "Why is there no rig count for November 2025?" The reason is the note on the month. Without one,
// the line on coverage says whether the publisher has the month yet.
import { formatPeriod } from '../../../shared/periods.ts';
import { account } from '../../account/index.ts';
import type { Context, Draft, SeriesView, Span, TaggedQuestion } from '../../contract.ts';
import { point } from '../../engine/index.ts';
import { smallWords } from '../../lexicon/words.ts';
import { latestMonth, textBlock } from '../../respond/blocks.ts';
import { measureInText, upperFirst } from '../../respond/words.ts';
import { spansOf } from '../../taggers/span.ts';

export interface MissingAsked {
  view: SeriesView;
  month: string;
  uses: Span[];
  words: number[];
}

const absent = /^(no|not|without|missing|blank|empty|absent|zero|unpublished)$/;
const around = /^(count|value|table|published|yet|still|source|show|shows|give|gives)$/;

/** Undefined when the month has a figure, or when a part of the question was not understood. */
export function readMissing(question: TaggedQuestion, context: Context): MissingAsked | undefined {
  const { spans, tokens } = question;
  const [period, ...periods] = spansOf(question, 'period');
  const measures = spansOf(question, 'measure');
  const [id = '', ...others] = new Set(measures.flatMap(({ value }) => value.ids));
  const view = context.measures.get(id);
  const isAsked =
    spans.some((span) => span.type === 'question' && span.value.word === 'why') &&
    tokens.some(({ text }) => absent.test(text));
  if (!isAsked || !view || others.length || periods.length || period?.value.form !== 'month')
    return undefined;
  const { month } = period.value;
  if (view.points.has(month)) return undefined;
  const words = tokens
    .filter(
      ({ text }) =>
        text === 'why' || [absent, around].some((it) => it.test(text)) || smallWords.has(text),
    )
    .map(({ index }) => index);
  const uses = spans.filter(
    (span) =>
      span.type === 'measure' ||
      span.type === 'period' ||
      span.tokens.every((index) => words.includes(index)),
  );
  return account(question, { uses, words }).blocking.length
    ? undefined
    : { view, month, uses, words };
}

/** Also for other questions about a month that has no figure, such as whether it was revised. */
export function withoutFigure(view: SeriesView, month: string): Draft {
  const { measure, latest = '' } = view;
  const note = measure.months.find(({ period }) => period === month)?.note;
  const subject = `${measureInText(measure)} in ${formatPeriod(month)}`;
  return {
    kind: 'not_covered',
    title:
      note || month <= latest
        ? `No figure for ${subject}`
        : `${upperFirst(subject)} is not published yet`,
    reading: `Why there is no figure for ${subject}.`,
    query: {
      intent: 'none',
      operation: 'point',
      measures: [measure.id],
      periods: [month],
      entities: [],
    },
    blocks: [...(note ? [textBlock('Why', note)] : []), latestMonth(view)],
    results: [point(view, month)],
  };
}
