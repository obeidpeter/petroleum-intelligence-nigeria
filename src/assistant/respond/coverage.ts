import { formatPeriods } from '../../shared/periods.ts';
import type { Calculation, Context, Coverage } from '../contract.ts';
import { describeAbsence } from '../engine/index.ts';
import { upperFirst } from './words.ts';

/** How many of the months have figures, which ones do not and why, and how final the figures are. */
export function coverageOf(results: readonly Calculation[], { measures, now }: Context): Coverage {
  const asked = unite(results.map((result) => result.asked));
  const missing = unite(results.map((result) => result.missing));
  const used = asked.length - missing.length;

  // Measures with the same gaps share their sentences.
  const reasons = new Map<string, string[]>();
  for (const result of results)
    for (const id of result.measures) {
      const view = measures.get(id);
      if (!view || view.measure.formula) continue;
      const own = result.missing.filter((month) => !view.points.has(month));
      for (const sentence of describeAbsence(own, view, now))
        reasons.set(sentence, [...(reasons.get(sentence) ?? []), view.measure.name]);
    }
  const several = new Set([...reasons.values()].flat()).size > 1;
  const texts = [
    count(used, asked),
    ...[...reasons].map(([sentence, names]) =>
      several ? `${[...new Set(names)].join(' and ')}: ${sentence}` : sentence,
    ),
    ...finality(results),
  ];
  return { text: texts.filter(Boolean).join(' '), used, expected: asked.length, missing };
}

const unite = (lists: readonly (readonly string[])[]) => [...new Set(lists.flat())].sort();

function count(used: number, asked: readonly string[]): string {
  const names = formatPeriods(asked);
  if (asked.length === 0) return 'No month was asked for.';
  if (asked.length === 1) return used ? `${names} is published.` : '';
  if (used === asked.length)
    return `${asked.length === 2 ? 'Both months are' : `All ${asked.length} months are`} published.`;
  return `${used || 'None'} of the ${asked.length} months asked for ${used === 1 ? 'is' : 'are'} published.`;
}

/** The regulator may still change a provisional figure. */
function finality(results: readonly Calculation[]): string[] {
  const points = results.flatMap((result) => result.points);
  const monthsWith = (status: string) =>
    unite([points.filter((point) => point.status === status).map((point) => point.month)]);
  const all = unite([points.map((point) => point.month)]);
  return (['provisional', 'revised'] as const).flatMap((status) => {
    const months = monthsWith(status);
    if (!months.length) return [];
    const subject =
      months.length === all.length
        ? all.length > 1
          ? 'The figures are'
          : 'The figure is'
        : `${upperFirst(formatPeriods(months))} ${months.length > 1 ? 'are' : 'is'}`;
    return status === 'provisional'
      ? `${subject} provisional, so the source may still change ${months.length > 1 ? 'them' : 'it'}.`
      : `${subject} revised from an earlier publication.`;
  });
}
