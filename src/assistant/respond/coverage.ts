import { formatPeriods } from '../../shared/periods.ts';
import type { Calculation, Context, Coverage, SeriesView } from '../contract.ts';
import { describeAbsence } from '../engine/index.ts';
import { storedInputs } from './inputs.ts';
import { listOf, capital } from './words.ts';
import { unique } from '../../shared/unique.ts';

/**
 * How many of the figures asked for are published, which ones are not and why, and how final they
 * are. Worked out for each measure, because one can have a month that another does not have yet.
 */
export function coverageOf(results: readonly Calculation[], ctx: Context): Coverage {
  const asked = new Map<string, Set<string>>();
  for (const result of results)
    for (const id of result.measures)
      asked.set(id, new Set([...(asked.get(id) ?? []), ...result.asked]));
  const all = [...asked].flatMap(([id, months]) => {
    const view = ctx.measures.get(id);
    return view ? [{ view, asked: [...months].sort() }] : [];
  });

  const names = new Map<string, string[]>();
  for (const { view, asked: months } of all) {
    const text = describe(view, months, all.length > 1, ctx);
    names.set(text, [...(names.get(text) ?? []), view.measure.name]);
  }
  const missing = all.flatMap(({ view, asked: months }) =>
    months.filter((month) => !view.points.has(month)),
  );
  const expected = all.reduce((sum, { asked: months }) => sum + months.length, 0);
  return {
    // Measures that agree in everything share one text.
    text: [...names]
      .map(([text, own]) => (names.size > 1 ? `${listOf(own)}: ${text}` : text))
      .join(' '),
    used: expected - missing.length,
    expected,
    missing: unique(missing).sort(),
  };
}

function describe(
  view: SeriesView,
  asked: readonly string[],
  isOneOfSeveral: boolean,
  ctx: Context,
): string {
  const missing = asked.filter((month) => !view.points.has(month));
  return [
    usedOf(asked.length - missing.length, asked),
    ...reasons(view, missing, ctx),
    ...finality(view, asked, isOneOfSeveral),
  ]
    .filter(Boolean)
    .join(' ');
}

function usedOf(used: number, asked: readonly string[]): string {
  const names = formatPeriods(asked);
  if (asked.length === 0) return 'No month was asked for.';
  if (asked.length === 1) return used ? `${names} is published.` : '';
  if (used === asked.length)
    return `${asked.length === 2 ? 'Both months are' : `All ${asked.length} months are`} published.`;
  return `${used || 'None'} of the ${asked.length} months asked for ${used === 1 ? 'is' : 'are'} published.`;
}

/** Why months are missing. A derived measure lacks a month when one of its parts does. */
function reasons(
  view: SeriesView,
  missing: readonly string[],
  { measures, now }: Context,
): string[] {
  const parts = view.measure.formula ? storedInputs(view.measure.id, measures) : [];
  const found = new Map<string, string[]>();
  for (const id of parts) {
    const part = measures.get(id);
    const own = missing.filter((month) => !part?.points.has(month));
    for (const sentence of part ? describeAbsence(own, part, now) : [])
      found.set(sentence, [...(found.get(sentence) ?? []), part?.measure.name ?? id]);
  }
  if (!found.size) return describeAbsence(missing, view, now);
  return [...found].map(([sentence, names]) =>
    names.length === parts.length ? sentence : `${listOf(names)}: ${sentence}`,
  );
}

/** The regulator may still change a provisional figure. */
function finality(view: SeriesView, asked: readonly string[], isOneOfSeveral: boolean): string[] {
  const points = asked.flatMap((month) => view.points.get(month) ?? []);
  return (['provisional', 'revised'] as const).flatMap((status) => {
    const months = points.filter((point) => point.status === status).map(({ month }) => month);
    if (!months.length) return [];
    const isPlural = months.length > 1 || (isOneOfSeveral && points.length === 1);
    const subject =
      months.length === points.length
        ? `The figure${isPlural ? 's are' : ' is'}`
        : `${capital(formatPeriods(months))} ${months.length > 1 ? 'are' : 'is'}`;
    return status === 'provisional'
      ? `${subject} provisional, so the source may still change ${isPlural ? 'them' : 'it'}.`
      : `${subject} revised from an earlier publication.`;
  });
}
