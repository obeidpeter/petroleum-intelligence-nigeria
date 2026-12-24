// One measure at two times, one in percent of the other: "gas flared in June as a percentage of gas
// flared in 2025", "what share of the exports of 2024 came in the fourth quarter".
import type { Calculation, Context, Draft, Span, TaggedQuestion } from '../../contract.ts';
import { overall, point, ratio, sumVolume } from '../../engine/index.ts';
import { calcOf, viewTable } from '../../respond/blocks.ts';
import { headline, lowerFirst, sayResult, textOf } from '../../respond/words.ts';
import { askedIn } from '../asked.ts';
import { partOf, queryOf, titleTime, type Part } from '../figures.ts';

export interface TimesRequest {
  part: Part;
  whole: Part;
  uses: Span[];
  words: number[];
}

/** Whether all months of the first are among those of the second, which has more. */
const isWithin = ({ months: own }: Part, { months: all }: Part) =>
  own.length < all.length && own.every((month) => all.includes(month));

export function readTimes(q: TaggedQuestion, ctx: Context): TimesRequest | undefined {
  const asked = askedIn(q);
  const { measures = [], periods = [], operations = [], units = [], negations = [] } = asked ?? {};
  const [first, second, ...more] = periods;
  const [cue, ...others] = operations.filter(({ value }) => value.name !== 'sum');
  const ids = new Set(measures.flatMap(({ value }) => value.ids));
  const view = ctx.measures.get([...ids].join());
  if (!view || !cue || !first || !second || more.length || others.length || units.length)
    return undefined;
  if (negations.length || cue.value.name !== 'share' || view.measure.quantity === 'share')
    return undefined;
  const between = q.tokens.slice(first.end, second.start);
  // "In June and July" is one list of times.
  if (between.every(({ text }) => /^(and|or|in|for|of|the|to)$/.test(text))) return undefined;

  const [a, b] = [partOf(view, [first]), partOf(view, [second])];
  // "What percentage of the price in 2025 was that in 2020" has the whole first.
  const isWholeFirst = cue.start < first.start;
  const isBackwards = isWithin(b, a) || (isWholeFirst && !isWithin(a, b));
  const [part, whole] = isBackwards ? [b, a] : [a, b];
  const verbs = between.filter(({ text }) => /^(was|were|is|came|come|fell|happened)$/.test(text));
  return {
    part,
    whole,
    uses: [...measures, ...periods, ...operations],
    words: verbs.map(({ index }) => index),
  };
}

export function answerTimes({ part, whole }: TimesRequest, ctx: Context): Draft {
  const { view } = part;
  const { measure } = view;
  // A part of a year is a part of its total. Two years, or two months, are set side by side.
  const { quantity } = measure;
  const isTotal = /^(rate|volume)$/.test(quantity) && isWithin(part, whole);
  const sides = [part, whole].map((own): Side => {
    const [month = '', ...others] = own.months;
    return {
      result: isTotal
        ? sumVolume(view, own.months)
        : others.length
          ? overall(view, own.months, ctx)
          : point(view, month),
      time: titleTime([own]) ?? '',
      kind: !others.length ? '' : isTotal || quantity === 'volume' ? ' in total' : ' on average',
    };
  }) as [Side, Side];
  const [own, all] = sides;
  const share = ratio(own.result, all.result, { percent: true });
  const subject = `${headline(measure.name, own.time)}, as a percentage of ${all.time}`;
  const [first, second] = sides.map(({ result, kind, time }) =>
    sayResult(result, (it) => `${textOf(it)}${kind} in ${time}`),
  );
  const isFound = share.value !== null;
  return {
    kind: isFound ? 'answer' : 'not_covered',
    title: isFound ? `${subject}: ${textOf(share)}` : `No percentage for ${lowerFirst(subject)}`,
    reading: `${subject}.`,
    query: queryOf('share', [part, whole], [share]),
    blocks: [
      calcOf(
        'How it is worked out',
        isFound
          ? `This site divides ${first} by ${second}: ${textOf(share)}.`
          : (share.refusal ?? ''),
        share,
      ),
      ...(share.asked.length <= 24 ? [viewTable('By month', view, share.asked)] : []),
    ],
    results: [share],
  };
}

interface Side {
  result: Calculation;
  time: string;
  kind: string;
}
