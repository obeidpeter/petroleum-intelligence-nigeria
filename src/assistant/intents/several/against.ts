// One figure set against another: which is higher and by how much, how many times as much, what is
// left of one without the other, or the highest of several.
import { formatPeriods } from '../../../shared/periods.ts';
import type { Block, Context, Draft } from '../../contract.ts';
import { difference, isPartOf, ratio, wholeOf } from '../../engine/index.ts';
import { calcOf, textBlock } from '../../respond/blocks.ts';
import { figure, headline, listOf, resultText, upperFirst, isOrAre } from '../../respond/words.ts';
import {
  alike,
  commonTime,
  figureBlocks,
  isAlike,
  latestOfAll,
  nameOf,
  namesOf,
  publishedBlocks,
  replyOf,
  summaryBlock,
  summaryOf,
  summaryWord,
  timeOf,
  titleTime,
  unitsOf,
  type Part,
  type Summary,
} from '../figures.ts';
import type { Request } from './read.ts';
import { sideBySide } from './side.ts';

export function against(request: Request, context: Context): Draft {
  const { operations, isYesOrNo, task } = request;
  const asks = (...names: string[]) => operations.some(({ name }) => names.includes(name));
  const isMinus = task === 'minus';
  // Crude oil is counted without condensate, so there is nothing to take away.
  const [one, two] = request.parts;
  if (isMinus && one && two && wholeOf([one.id, two.id], context)) {
    const summary = summaryOf(one, context);
    return replyOf([one], context, {
      kind: 'not_covered',
      title: `Nothing to take away: the figure for ${nameOf(one)} has no ${nameOf(two)} in it`,
      reading: headline(namesOf([one, two], 'minus'), timeOf(one)),
      operation: 'point',
      blocks: [
        textBlock('Why', `The source counts ${namesOf([one, two])} apart from each other.`),
        ...figureBlocks([summary]),
      ],
      results: [summary.result],
    });
  }

  const direction = operations.find((item) => item.direction)?.direction;
  const parts = alike(inCommon(request.parts));
  const time = commonTime(parts);
  const isDifference = isMinus || (asks('difference') && !asks('compare'));
  if (!isAlike(parts)) {
    // Oil and gas have no common unit. A comparison shows both, and a difference does not exist.
    const why = `${unitsOf(parts)}, so one cannot be subtracted from the other or called higher.`;
    const draft = sideBySide(request, context, why);
    // "Compare oil and gas" is answered by both figures. "Is oil higher than gas?" is not.
    return draft.kind !== 'answer' || (asks('compare') && !direction)
      ? draft
      : {
          ...draft,
          kind: 'not_covered',
          title: `${headline(`No comparison of ${namesOf(parts)}`, time ?? '')}: the units differ`,
        };
  }

  const summaries = summariesOf(
    parts,
    context,
    asks('mean') ? 'mean' : asks('sum') ? 'sum' : undefined,
  );
  const results = summaries.map(({ result }) => result);
  const reading = readingOf(request, summaries);
  const operation = isDifference ? 'difference' : 'compare';
  const lacking = summaries.filter(({ result }) => result.value === null);
  if (lacking.length)
    return replyOf(parts, context, {
      kind: 'not_covered',
      title: headline(
        `No figure for ${namesOf(
          lacking.map(({ part }) => part),
          'or',
        )}`,
        time ?? '',
      ),
      reading,
      operation,
      blocks: figureBlocks(summaries),
      results,
    });

  const isLowest =
    direction === 'down' || asks('min') || operations.some(({ order }) => order === 'lowest');
  const inOrder = summaries.toSorted(
    (a, b) => ((b.result.value as number) - (a.result.value as number)) * (isLowest ? -1 : 1),
  );
  // "Which is higher, exports or supply?" is answered by the name of the higher one.
  const isWhich = !isYesOrNo && (asks('max') || asks('min') || (asks('compare') && direction));
  const [first, second, ...rest] = (isWhich ? inOrder : summaries) as [
    Summary,
    Summary,
    ...Summary[],
  ];
  if (rest.length || asks('rank')) {
    const say = ({ part, result }: Summary) => `${nameOf(part)} ${resultText(result)}`;
    const when = titleTime(parts) ?? formatPeriods(results.flatMap(({ used }) => used));
    return replyOf(parts, context, {
      title: asks('rank')
        ? `${when}, from the ${isLowest ? 'lowest' : 'highest'}: ${listOf(inOrder.map(say))}`
        : `${isLowest ? 'Lowest' : 'Highest'} of ${inOrder.length}, ${when}: ${say(inOrder[0] as Summary)}`,
      reading: `${reading}, the ${isLowest ? 'lowest' : 'highest'} first`,
      operation: 'rank',
      blocks: inOrder.map(summaryBlock),
      results,
    });
  }

  const gap = difference(first.result, second.result);
  const value = gap.value as number;
  const times = ratio(first.result, second.result);
  const isRatio = asks('ratio') && times.value !== null;
  // The digits that both have: 7.917 and 5.9 are 2.0 apart.
  const digits = Math.min(first.result.digits, second.result.digits);
  const unit = gap.unit === '%' ? 'percentage points' : gap.unit;
  const size = figure(isMinus ? value : Math.abs(value), unit, digits);
  const [a, b] = [nameOf(first.part), nameOf(second.part)];
  const relation =
    value === 0 ? `the same as ${b}` : `${size} ${value > 0 ? 'higher' : 'lower'} than ${b}`;
  const isSo = value !== 0 && value > 0 === (direction === 'up');
  const when = titleTime(parts) ?? '';
  const subject = headline(`${summaryWord[first.by]} ${a}`.trim(), when || timeOf(first.part));
  const other = time ? '' : `, ${timeOf(second.part)}`;
  return replyOf(parts, context, {
    title: isRatio
      ? `${subject}: ${resultText(times)} ${b}${other}`
      : isMinus
        ? `${headline(`${a} minus ${b}`, when)}: ${size}`
        : isDifference && !direction
          ? `${headline(`Difference between ${a} and ${b}`, when)}: ${size}`
          : `${isYesOrNo && direction ? (isSo ? 'Yes. ' : 'No. ') : ''}${subject}: ${relation}${other}`,
    reading,
    operation,
    blocks: [
      ...[first, second].map(summaryBlock),
      calcOf('Difference', `${upperFirst(a)} ${isOrAre(a)} ${relation}.`, {
        ...gap,
        digits,
        value: Math.abs(value),
      }),
      ...(isRatio
        ? [
            calcOf(
              'How many times',
              `${upperFirst(a)} ${isOrAre(a)} ${resultText(times)} ${b}.`,
              times,
            ),
          ]
        : []),
      ...shareOfWhole(first, second, context),
      // Figures that were put into another unit to compare them, as the source has them.
      ...parts.flatMap(({ view, months }, at) =>
        months.length === 1
          ? publishedBlocks(
              (request.parts[at] as Part).view,
              months[0] as string,
              view.measure.unit,
            )
          : [],
      ),
    ],
    results,
  });
}

/** "Crude oil is 90.24% of oil and condensate." */
function shareOfWhole(first: Summary, second: Summary, context: Context): Block[] {
  const [part, whole] = isPartOf(first.part.id, second.part.id, context)
    ? [first, second]
    : [second, first];
  const share = ratio(part.result, whole.result, { percent: true });
  if (share.value === null || !isPartOf(part.part.id, whole.part.id, context)) return [];
  const name = nameOf(part.part);
  const text = `${upperFirst(name)} ${isOrAre(name)} ${resultText(share)} of ${nameOf(whole.part)}.`;
  return [calcOf('As a share', text, share)];
}

/** Figures for a time that nobody named are of the latest month that all of them have. */
export function inCommon(parts: readonly Part[]): Part[] {
  if (parts.some(({ periods }) => periods.length)) return [...parts];
  const month = latestOfAll(parts.map(({ view }) => view));
  return month === undefined ? [...parts] : parts.map((part) => ({ ...part, months: [month] }));
}

/** One figure for each, over the months that all of them have when they are asked for together. */
function summariesOf(parts: readonly Part[], context: Context, wanted?: 'mean' | 'sum'): Summary[] {
  const isShared = commonTime(parts) !== undefined;
  const months = parts[0]?.months.filter((month) =>
    parts.every(({ view }) => view.points.has(month)),
  );
  return parts.map((part) => summaryOf(part, context, isShared ? months : undefined, wanted));
}

/** "Total gas exports against total domestic gas, 2025". */
function readingOf({ task, operations }: Request, summaries: readonly Summary[]): string {
  const time = commonTime(summaries.map(({ part }) => part));
  const subjects = summaries.map(({ part, by }) =>
    `${summaryWord[by].toLowerCase()} ${nameOf(part)}${time ? '' : ` in ${timeOf(part)}`}`.trim(),
  );
  const joint = task === 'minus' ? 'minus' : operations.length ? 'against' : 'and';
  return headline(listOf(subjects, subjects.length > 2 ? 'and' : joint), time ?? '');
}
