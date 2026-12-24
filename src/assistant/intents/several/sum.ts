// Several figures added up. That is right only for different parts of one whole, as the balances in
// data/balances/ have them. Everything else gets the separate figures and the reason.
import { formatPeriods } from '../../../shared/periods.ts';
import type { Context, Draft } from '../../contract.ts';
import { add, isPartOf, point, wholeOf } from '../../engine/index.ts';
import { calcOf } from '../../respond/blocks.ts';
import { headline, resultText, upperFirst } from '../../respond/words.ts';
import {
  commonTime,
  figureBlocks,
  isAlike,
  nameOf,
  namesOf,
  replyOf,
  summaryOf,
  textBlock,
  titleTime,
  unitsOf,
  type Part,
  type Summary,
} from '../figures.ts';
import { inCommon } from './against.ts';
import type { Request } from './read.ts';

export function together(request: Request, context: Context): Draft {
  const parts = inCommon(request.parts);
  const months = parts[0]?.months ?? [];
  const time = commonTime(parts);
  const whole =
    time === undefined
      ? undefined
      : wholeOf(
          parts.map((part) => part.id),
          context,
        );
  const both = months.filter((month) => parts.every(({ view }) => view.points.has(month)));
  const summaries = parts.map((part) => summaryOf(part, whole ? both : undefined, 'sum'));
  const results = summaries.map(({ result }) => result);
  const names = namesOf(parts);
  const lacking = summaries.filter(({ result }) => !result.used.length);
  const reply = {
    reading: headline(
      `${names} added up`,
      time ?? formatPeriods(results.flatMap(({ used }) => used)),
    ),
    operation: 'sum' as const,
  };
  const figures = figureBlocks(summaries);
  const sum = whole && isAlike(parts) ? add(results) : undefined;
  if (!whole || !sum || sum.value === null)
    return replyOf(parts, context, {
      ...reply,
      kind: 'not_covered',
      title: headline(`${whole ? 'No complete total' : 'No total'} for ${names}`, time ?? ''),
      blocks: [
        ...(whole && lacking.length ? [] : [textBlock('Why', whyNoSum(parts, context))]),
        ...figures,
      ],
      results,
    });

  const total = context.measures.get(whole.whole);
  const published = total && both.length === 1 ? point(total, both[0] as string) : undefined;
  const isPublished = whole.isComplete && published?.value != null;
  const wholeName = total ? nameOf({ view: total }) : '';
  const notes = whole.exceptions
    .filter(({ period }) => both.includes(period))
    .map(({ note }) => ` ${note}`);
  return replyOf(parts, context, {
    ...reply,
    title: `${headline(`${names} together`, titleTime(parts) ?? '')}: ${resultText(sum)}`,
    blocks: [
      calcOf(
        'Together',
        `${upperFirst(summaries.map(say).join(' plus '))} is ${resultText(sum)}.`,
        sum,
      ),
      ...figures,
      textBlock(
        'What the sum is',
        whole.isComplete
          ? `These are all the parts of ${wholeName}${isPublished ? `, which the source gives as ${resultText(published)}` : ''}.${notes.join('')}`
          : `These are different parts of ${wholeName}, so they can be added up. They are not all of it.`,
      ),
    ],
    results: [...results, ...(isPublished ? [published] : [])],
  });
}

const say = ({ part, result }: Summary) => `${nameOf(part)} (${resultText(result)})`;

function whyNoSum(parts: readonly Part[], context: Context): string {
  if (!isAlike(parts)) return `${unitsOf(parts)}. Figures in different units cannot be added up.`;
  if (commonTime(parts) === undefined)
    return 'The figures are for different months, so they are not added up.';
  for (const part of parts)
    for (const other of parts)
      if (isPartOf(part.id, other.id, context))
        return `${upperFirst(nameOf(other))} already includes ${nameOf(part)}, so a sum would count it twice.`;
  const { quantity } = parts[0]?.view.measure ?? {};
  if (quantity === 'price' || quantity === 'share' || quantity === 'days')
    return 'Prices, percentages and days of stock have no sum.';
  return 'No source gives these as separate parts of one total.';
}
