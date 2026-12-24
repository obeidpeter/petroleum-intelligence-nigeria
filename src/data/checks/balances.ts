// Series that must add up. An exception is allowed only for a month that needs one.
import { isWithin } from '../../shared/tolerance.ts';
import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

/** A report gives a whole year in several tables, which differ a little: 0.004% so far. */
const yearTolerance = 0.0001;

export function checkBalances({ balances, series }: Parsed, report: Report) {
  for (const balance of balances) {
    const tell = (field: string, message: string) =>
      report(fileOf('balances', balance), field, message);
    const { total, parts, tolerance, exceptions } = balance;
    checkUnique([total, ...parts], (index, id) =>
      tell(`parts[${index - 1}]`, `"${id}" is named twice in this balance`),
    );
    checkUnique(
      exceptions.map(({ period }) => period),
      (index, period) => tell(`exceptions[${index}]`, `${period} is listed twice`),
    );

    const whole = series.find(({ id }) => id === total);
    const pieces = parts.flatMap((id) => series.find((item) => item.id === id) ?? []);
    // An unknown series is reported with the other references.
    if (!whole || pieces.length !== parts.length) continue;
    const others = pieces.filter(({ unit }) => unit !== whole.unit);
    for (const { id, unit } of others)
      tell('parts', `"${id}" is in ${unit}, and ${total} is in ${whole.unit}`);
    if (others.length || new Set([total, ...parts]).size <= parts.length) continue;

    const checked = new Set<string>();
    for (const { period, value } of whole.observations) {
      const values = pieces.map(
        ({ observations }) => observations.find((row) => row.period === period)?.value ?? null,
      );
      if (value === null || values.some((part) => part === null)) continue;
      checked.add(period);
      const sum = values.reduce<number>((all, part) => all + (part ?? 0), 0);
      const allowed = Math.max(tolerance.absolute ?? 0, (tolerance.relative ?? 0) * value);
      const exception = exceptions.findIndex((item) => item.period === period);
      if (isWithin(sum, value, allowed)) {
        if (exception >= 0)
          tell(`exceptions[${exception}]`, `the figures for ${period} add up; remove this entry`);
      } else if (exception < 0)
        tell(
          period,
          `the parts add up to ${shown(sum)}, not to ${total} (${value}); correct a figure, or list the month as an exception with a note`,
        );
    }
    if (!checked.size) tell('parts', 'no month has a figure for the total and for every part');
    // Nobody but the person who types them has seen these, so a wrong digit has to show here.
    for (const { year, value } of whole.annual ?? []) {
      const values = pieces.map(
        ({ annual = [] }) => annual.find((item) => item.year === year)?.value ?? null,
      );
      if (values.some((part) => part === null)) continue;
      const sum = values.reduce<number>((all, part) => all + (part ?? 0), 0);
      if (!isWithin(sum, value, yearTolerance * value))
        tell(
          String(year),
          `the parts of the whole year add up to ${shown(sum)}, not to ${total} (${value}); correct "annual" of one of them`,
        );
    }
    exceptions.forEach(({ period }, index) => {
      if (checked.size && !checked.has(period))
        tell(`exceptions[${index}]`, `${period} is not checked, because a figure is absent`);
    });
  }
}

/** A sum of decimals without the noise of binary fractions. */
const shown = (value: number) => Number(value.toFixed(6));
