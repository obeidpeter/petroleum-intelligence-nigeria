/** What a daily rate adds up to over days, for units whose name does not say it. */
const totals: Record<string, { unit: string; factor: number }> = {
  'kb/d': { unit: 'million barrels', factor: 0.001 },
  'mb/d': { unit: 'million barrels', factor: 1 },
  'm b/d': { unit: 'million barrels', factor: 1 },
};

/** The unit of a total over days, and what to multiply by. "Million litres a day": million litres. */
export function totalUnit(rate: string): { unit: string; factor: number } | undefined {
  if (totals[rate]) return totals[rate];
  const unit = /^(.+?)(?: a day| per day|\/d)$/.exec(rate)?.[1];
  return unit ? { unit, factor: 1 } : undefined;
}
