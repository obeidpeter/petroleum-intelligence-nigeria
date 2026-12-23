import { formatNumber } from '../../shared/format.ts';
import { isPublished } from '../../shared/observation.ts';
import { formatPeriod, monthNames, toPeriod } from '../../shared/periods.ts';
import type { Metric } from '../../shared/types.ts';
import { measureIn } from './measure.ts';
import { cite, line, response, type LegacyIntent } from './question.ts';

/** Reported figures for one month, or a comparison of two. */
export const series: LegacyIntent = ({ data, q }) => {
  const id = measureIn(q);
  if (!id) return;
  const metric = data.metrics[id] as Metric;
  const available = metric.rows.filter(isPublished);
  const latest = available.at(-1);
  if (!latest)
    return response('No verified figures available', [line('Coverage', metric.description)]);
  const year = q.match(/\b20\d\d\b/)?.[0] || latest.period.slice(0, 4);
  const matcher =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:[ ,/-]+(20\d\d))?\b|\b(20\d\d)-(0[1-9]|1[0-2])\b/g;
  let periods = [
    ...new Set(
      [...q.matchAll(matcher)].map((match) =>
        match[3]
          ? match[3] + '-' + match[4]
          : toPeriod(
              Number(match[2] || year),
              monthNames.findIndex((name) => name.toLowerCase().startsWith(match[1] ?? '')) + 1,
            ),
      ),
    ),
  ];
  if (!periods.length && /annual|full.year|year.to.date|ytd|whole year/.test(q))
    return response(
      'Annual aggregate unavailable',
      [
        line(
          'Coverage',
          'The pilot contains monthly observations and has no verified annual aggregate for this measure.',
        ),
      ],
      [],
      { metric: id },
    );
  if (
    periods.length === 1 &&
    /compar|chang|rise|fall|increase|decrease|movement|month.on.month/.test(q)
  ) {
    const index = metric.rows.findIndex((row) => row.period === periods[0]);
    const previous = index > 0 ? metric.rows[index - 1] : undefined;
    if (previous) periods.unshift(previous.period);
  }
  if (periods.length > 2)
    return response(
      'Choose up to two months',
      [
        line(
          'Clarification',
          'Use the dashboard trend for a longer view, or ask for a comparison of two months.',
        ),
      ],
      [],
      { metric: id },
    );
  if (
    !periods.length &&
    q.match(/\b20\d\d\b/) &&
    !available.some((row) => row.period.startsWith(year))
  ) {
    return response('Reporting year unavailable', [
      line(
        'Coverage',
        'There are no published pilot observations for ' +
          year +
          ' in this series. The latest available month is ' +
          formatPeriod(latest.period) +
          '.',
      ),
    ]);
  }
  if (!periods.length) {
    const previous = available.at(-2);
    periods =
      /compar|change|versus|movement|month.on.month/.test(q) && previous
        ? [previous.period, latest.period]
        : [latest.period];
  }
  periods.sort();
  const selected = periods
    .map((period) => metric.rows.find((row) => row.period === period))
    .filter(isPublished);
  if (selected.length < periods.length) {
    const missing = periods.filter((period) => !selected.some((row) => row.period === period));
    return response(
      'A requested period is unavailable',
      [
        line(
          'Coverage',
          'The pilot has no verified figure for ' +
            missing.map((period) => formatPeriod(period)).join(' and ') +
            '. The latest available month for ' +
            metric.name.toLowerCase() +
            ' is ' +
            formatPeriod(latest.period) +
            '.',
        ),
      ],
      [],
      { metric: id },
    );
  }
  const lines = selected.map((row) =>
    line(
      'Reported fact',
      formatPeriod(row.period) +
        ' recorded ' +
        formatNumber(row.value) +
        ' ' +
        metric.unit +
        ' for ' +
        metric.name.toLowerCase() +
        ' (' +
        row.status +
        ').',
    ),
  );
  const [start, end] = selected;
  if (start && end) {
    const change = end.value - start.value;
    const percent = start.value
      ? ' (' + formatNumber(Math.abs((change / start.value) * 100)) + '%)'
      : '';
    lines.push(
      line(
        'Calculation',
        'From ' +
          formatPeriod(start.period) +
          ' to ' +
          formatPeriod(end.period) +
          ', the reported figure ' +
          (change > 0 ? 'rose by ' : change < 0 ? 'fell by ' : 'changed by ') +
          formatNumber(Math.abs(change)) +
          ' ' +
          metric.unit +
          percent +
          '.',
      ),
    );
  }
  lines.push(line('Interpretation', metric.description));
  const sources = [...new Set(selected.map((row) => row.source || metric.source))].map((key) =>
    cite(
      data,
      key,
      selected
        .filter((row) => (row.source || metric.source) === key)
        .map((row) => formatPeriod(row.period))
        .join(' and '),
    ),
  );
  return response(
    /brief|memo/.test(q) ? 'Briefing · ' + metric.name : metric.name,
    lines,
    sources,
    { metric: id, periods, chart: /chart|plot|graph/.test(q) },
  );
};
