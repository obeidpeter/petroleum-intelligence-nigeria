// Several figures next to each other.
import { formatPeriods } from '../../../shared/periods.ts';
import type { Context, Draft, Operation } from '../../contract.ts';
import { point } from '../../engine/index.ts';
import { statOf, prose } from '../../respond/blocks.ts';
import { headline, textOf } from '../../respond/words.ts';
import {
  byMonth,
  commonTime,
  missingBlocks,
  nameOf,
  namesOf,
  replyOf,
  summaryBlock,
  summaryOf,
  timeOf,
  titleOf,
  titleTime,
  type Part,
} from '../figures.ts';
import type { Request } from './read.ts';

/** More figures than this do not fit in a title. */
const forTitle = 4;
const inWords = { month: '', mean: ' on average', sum: ' in total', share: '' };

export function sideBySide(
  { parts, operations }: Pick<Request, 'parts' | 'operations'>,
  ctx: Context,
  /** Why the figures are not set against each other, when that was asked for. */
  why?: string,
): Draft {
  const results = parts.flatMap(({ view, months }) => months.map((month) => point(view, month)));
  const has = (part: Part) => part.months.some((month) => part.view.points.has(month));
  const found = parts.filter(has);
  const isLatest = parts.every(({ periods }) =>
    periods.every(({ value }) => value.form === 'latest'),
  );
  const isList =
    parts.some(({ months }) => months.length > 1) || operations.some(({ name }) => name === 'list');
  const operation: Operation = why ? 'compare' : isList ? 'list' : isLatest ? 'latest' : 'point';
  const time = commonTime(parts);
  const names = namesOf(parts);
  const reading = isLatest
    ? headline(
        names,
        parts.some(({ periods }) => periods.some(({ value }) => 'shared' in value))
          ? 'the latest month in which all of them have a figure'
          : 'the latest published month of each',
      )
    : time
      ? headline(names, time)
      : parts.map((part) => `${nameOf(part)}, ${timeOf(part)}`).join('; ');
  if (!found.length)
    return replyOf(parts, ctx, {
      kind: 'not_covered',
      title: `No figures for ${time ?? 'these months'}: ${names}`,
      reading,
      operation,
      blocks: missingBlocks(parts),
      results,
    });

  const figures = found.map((part) => summaryOf(part, ctx));
  const lacking = parts.filter((part) => !has(part));
  // "By month" is answered by the table.
  const isShort =
    found.length <= forTitle &&
    figures.every(({ result }) => result.value !== null) &&
    !operations.some(({ name }) => name === 'list');
  const shown = figures.map(({ part, result, by }) => ({
    part,
    text: `${textOf(result)}${inWords[by]}`,
  }));
  return replyOf(parts, ctx, {
    title: isShort
      ? `${titleOf(shown)}${lacking.length ? `; no figure for ${namesOf(lacking, 'or')}` : ''}`
      : headline(names, titleTime(parts) ?? formatPeriods(results.flatMap(({ used }) => used))),
    reading,
    operation,
    blocks: [
      ...(why ? [prose('Different units', why)] : []),
      ...(isList
        ? [
            ...(isShort ? figures.map(summaryBlock) : []),
            byMonth(
              parts,
              parts.flatMap(({ months }) => months),
            ),
          ]
        : figures.flatMap(({ part, result }) =>
            result.points.map((item) => statOf(part.view.measure, item)),
          )),
      ...missingBlocks(lacking),
    ],
    results: [...results, ...figures.map(({ result }) => result)],
  });
}
