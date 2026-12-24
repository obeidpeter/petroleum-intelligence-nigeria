// Several figures next to each other.
import { formatPeriods } from '../../../shared/periods.ts';
import type { Context, Draft, Operation } from '../../contract.ts';
import { point } from '../../engine/index.ts';
import { statOf } from '../../respond/blocks.ts';
import { headline, resultText } from '../../respond/words.ts';
import {
  byMonth,
  commonTime,
  missingBlocks,
  nameOf,
  namesOf,
  replyOf,
  textBlock,
  timeOf,
  titleOf,
  titleTime,
  type Part,
} from '../figures.ts';
import type { Request } from './read.ts';

/** More figures than this do not fit in a title. */
const inTitle = 4;

export function sideBySide(
  { parts, operations }: Pick<Request, 'parts' | 'operations'>,
  context: Context,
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
    ? headline(names, 'the latest published month of each')
    : time
      ? headline(names, time)
      : parts.map((part) => `${nameOf(part)}, ${timeOf(part)}`).join('; ');
  if (!found.length)
    return replyOf(parts, context, {
      kind: 'not_covered',
      title: `No figures for ${time ?? 'these months'}: ${names}`,
      reading,
      operation,
      blocks: missingBlocks(parts),
      results,
    });

  const single = found.filter(({ months }) => months.length === 1);
  const figures = single.map((part) => ({
    part,
    result: point(part.view, part.months[0] as string),
  }));
  const lacking = parts.filter((part) => !has(part));
  const isShort = single.length === found.length && single.length <= inTitle;
  const shown = figures.map(({ part, result }) => ({ part, text: resultText(result) }));
  return replyOf(parts, context, {
    title: isShort
      ? `${titleOf(shown)}${lacking.length ? `; no figure for ${namesOf(lacking, 'or')}` : ''}`
      : headline(names, titleTime(parts) ?? formatPeriods(results.flatMap(({ used }) => used))),
    reading,
    operation,
    blocks: [
      ...(why ? [textBlock('Different units', why)] : []),
      ...(isList
        ? [
            byMonth(
              parts,
              parts.flatMap((part) => part.months),
            ),
          ]
        : figures.flatMap(({ part, result }) =>
            result.points.map((item) => statOf(part.view.measure, item)),
          )),
      ...missingBlocks(lacking),
    ],
    results,
  });
}
