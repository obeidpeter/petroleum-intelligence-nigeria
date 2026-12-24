import { latestPeriod } from '../../shared/freshness.ts';
import { periodRange } from '../../shared/periods.ts';
import type { Series } from '../schema.ts';
import { checkUnique, fileOf, type Ids, type Parsed, type Report } from './shared.ts';
import { units, type Display } from './units.ts';

/** A larger change from one published figure to the next needs a note. */
const largestJump = 0.4;
/** A report can count a year anew, but not to more than twice or less than half of the months. */
const furthestApart = 2;
/** The start page and the assistant name these series in their code. */
const neededSeries = ['combined', 'crude', 'gas', 'domestic'];

/** True when a figure is so far from the one before it that a note must explain it. */
export const isJump = (
  { smallChange = 0 }: Pick<Series, 'smallChange'>,
  value: number,
  before: number | undefined,
): boolean =>
  before !== undefined && Math.abs(value - before) > Math.max(largestJump * before, smallChange);

export function checkSeries({ series: all, site, releases }: Parsed, ids: Ids, report: Report) {
  for (const series of all) {
    checkMonths(series);
    checkAnnual(series);
    checkUnit(series);
    checkPart(series);
  }
  checkUnique(
    all.map(({ display }) => display.order),
    (index, order) => {
      const file = fileOf('series', all[index] as Series);
      report(file, 'display.order', `the place ${order} is taken twice`);
    },
  );
  for (const id of neededSeries)
    if (!ids.series.has(id)) report(`series/${id}.json`, '', 'the dashboard needs this series');

  function checkMonths(series: Series) {
    const file = fileOf('series', series);
    const figures = series.observations.filter((row) => row.value !== null);
    const usesReleases = figures.some((row) => row.release !== undefined);
    const newest = latestPeriod(series.observations) ?? '';
    if (figures.length && !usesReleases && site && !site.awaitingRelease?.includes(series.id))
      report(file, 'observations', 'the figures name no release; load them from their file');
    const seen = new Set<string>();
    let previous = '';
    let published: number | undefined;
    for (const { period, value, status, note, release: id } of series.observations) {
      if (seen.has(period)) report(file, period, 'the month appears twice');
      else if (period < previous) report(file, period, 'the months are not in order');
      else if (previous)
        for (const absent of periodRange(previous, period).slice(1, -1))
          report(file, absent, 'the month is not listed; add it with the value null');
      seen.add(period);
      previous = period;
      if (status === 'not_yet_published' && period < newest)
        report(
          file,
          period,
          `is still to come, but ${newest} has a figure; a month that was skipped is "missing"`,
        );
      if (value === null) continue;

      if (site && period > site.checkedOn.slice(0, 7))
        report(file, period, `has a figure, but the data was checked on ${site.checkedOn}`);
      if (usesReleases && id === undefined) report(file, period, 'the figure names no release');
      const release = releases.find((item) => item.id === id);
      if (release && (period < release.covers.from || period > release.covers.to))
        report(file, period, `the release "${id}" does not cover this month`);
      if (isJump(series, value, published) && !note)
        report(
          file,
          period,
          `${value} differs by more than ${largestJump * 100}% from the figure before it (${published}); correct it or add a note`,
        );
      published = value;
    }
    if (published === undefined)
      report(file, 'observations', 'no month has a figure; add the series once one is published');
  }

  /** The figures for whole years stand beside the average or the total of twelve months. */
  function checkAnnual({ id, annual = [], quantity, observations }: Series) {
    const file = fileOf('series', { id });
    if (annual.length && quantity !== 'rate' && quantity !== 'volume')
      report(file, 'annual', `is for a rate or a volume, not for a ${quantity}`);
    annual.forEach(({ year, value }, index) => {
      const field = `annual[${index}]`;
      const before = annual[index - 1]?.year;
      if (before !== undefined && year <= before)
        report(file, `${field}.year`, 'the years are not in order, or one is there twice');
      const months = observations.flatMap((row) =>
        row.period.startsWith(`${year}-`) && row.value !== null ? [row.value] : [],
      );
      if (!months.length) {
        report(file, `${field}.year`, `no month of ${year} has a figure to compare it with`);
        return;
      }
      const total = months.reduce((sum, month) => sum + month, 0);
      const own = quantity === 'volume' ? (total / months.length) * 12 : total / months.length;
      if (Math.max(value / own, own / value) > furthestApart)
        report(file, `${field}.value`, `${value} is far from what the months give (${own})`);
    });
  }

  function checkUnit({ id, unit, quantity, display, observations }: Series) {
    const file = fileOf('series', { id });
    const known = Object.hasOwn(units, unit) ? units[unit] : undefined;
    if (!known) {
      report(
        file,
        'unit',
        `"${unit}" is not one of ${Object.keys(units).join(', ')}; correct it, or add the unit to src/data/checks/units.ts`,
      );
      return;
    }
    if (quantity !== known.quantity)
      report(file, 'quantity', `a figure in ${unit} is a ${known.quantity}, not a ${quantity}`);
    if (
      !known.displays.some(
        ({ unit, divisor, perDay = false }) =>
          unit === display.unit &&
          divisor === display.divisor &&
          perDay === (display.perDay ?? false),
      )
    )
      report(
        file,
        'display',
        `${unit} is shown as ${known.displays.map(describeDisplay).join(' or ')}`,
      );
    for (const { period, value } of observations)
      if (value !== null && value > known.largest)
        report(file, period, `${value} is too large for a national figure in ${unit}`);
  }

  function checkPart(part: Series) {
    if (part.partOf === undefined) return;
    const file = fileOf('series', part);
    if (part.partOf === part.id) report(file, 'partOf', 'a series cannot be part of itself');
    const whole = all.find((series) => series.id === part.partOf);
    if (!whole) return;
    if (whole.unit !== part.unit)
      report(file, 'partOf', `${whole.id} is in ${whole.unit}, not ${part.unit}`);
    for (const { period, value } of part.observations) {
      const total = whole.observations.find((row) => row.period === period)?.value;
      if (value !== null && total != null && value > total)
        report(file, period, `${value} is larger than ${whole.id} (${total}), which includes it`);
    }
  }
}

const describeDisplay = ({ unit, divisor, perDay }: Display) =>
  `"${unit}" with the divisor ${divisor}${perDay ? ' and perDay' : ''}`;
