import { addMonths, formatPeriod, periodRange } from '../../../shared/periods.ts';
import { type Context, reply, text } from '../../common.ts';
import type { AskResponse, Block, Operation } from '../../contract.ts';
import { buildMetric, convert, daily, measuresIn, type Metric, type Reading } from './measures.ts';
import { readWindow, type Window } from './periods.ts';
import { calc, highest, lowest, ranking, results, threshold, testLimit } from './results.ts';

const changing =
  /\b(?:compar\w*|chang\w*|rise|rose|rising|fall|fell|falling|increas\w*|decreas\w*|declin\w*|drop\w*|grew|growth|versus|vs|higher|lower|up|down|movement|delta|gap|difference|month.on.month|mom)\b/;
const trend =
  /\b(?:trend\w*|chart|graph|plot|mov\w*|since|after|recover\w*|by month|each month|month.by.month|monthly|every month|history|historical|time series)\b/;
const average = /\b(?:average|mean|avg)\b/;

function operation(q: string, window: Window, metrics: Metric[]): Operation {
  const { months, groups } = window;
  const { n, nth } = ranking(q);
  if (
    groups &&
    /\b(?:quarter|quarterly|quarters|q[1-4]|half|halves|h[12])\b/.test(q) &&
    !/\b(?:each month|which month|by month|month.by.month)\b/.test(q)
  ) {
    if (average.test(q) || daily(q)) return 'mean';
    if (/\b(?:total|sum|volume)\b/.test(q)) return 'sum';
    if (
      highest.test(q) ||
      lowest.test(q) ||
      changing.test(q) ||
      /quarterly|by quarter|each quarter/.test(q)
    )
      return metrics.every((m) => m.unit === 'MMSCF') ? 'sum' : 'mean';
  }
  if (groups && average.test(q)) return 'mean';
  if (groups && changing.test(q) && /(?:published|reported|available) months/.test(q))
    return metrics.every((m) => m.unit === 'MMSCF') ? 'sum' : 'mean';
  if (highest.test(q) && lowest.test(q)) return 'difference';
  if (/\b(?:rank\w*|median)\b/.test(q) || ((n || nth) && (highest.test(q) || lowest.test(q))))
    return 'rank';
  if (highest.test(q)) return 'max';
  if (lowest.test(q)) return 'min';
  if (threshold.test(q)) {
    if (
      !months.length &&
      metrics.some((m) => m.unit === '%') &&
      !/\b(?:months|how often|each month|monthly|which month)\b/.test(q)
    )
      return 'latest';
    return 'range';
  }
  if (average.test(q)) return 'mean';
  const share = metrics.some((metric) => metric.unit === '%');
  if (share && !changing.test(q)) return 'share';
  const total =
    /\b(?:sum|add up|total(?! liquids)|annual|cumulative|in all|altogether)\b/.test(q) ||
    (/\b(?:how (?:many|may)|million) (?:million )?barrels?\b/.test(q) && !daily(q));
  if (total && !daily(q)) return 'sum';
  if (months.length > 2) return trend.test(q) ? 'trend' : changing.test(q) ? 'compare' : 'range';
  if (months.length === 2) return 'compare';
  if (changing.test(q)) return 'compare';
  if (months.length === 1) return 'point';
  if (trend.test(q) && !/\b(?:current|latest|most recent)\b/.test(q)) return 'trend';
  return 'latest';
}

function select(metric: Metric, window: Window, op: Operation, multi: boolean): string[] {
  const latest = metric.rows.at(-1)?.period;
  const first = metric.rows[0]?.period;
  const { months } = window;
  if (!latest || !first) return months;
  if (op === 'compare' && !multi && months.length < 2) {
    const end = months[0] ?? latest;
    return end === '2000-01' ? [end] : [addMonths(end, -1), end];
  }
  if (months.length) return months;
  if (op === 'latest' || op === 'share' || op === 'compare') return [latest];
  return periodRange(first, latest);
}

const label = (period: string) => formatPeriod(period);
function span(months: string[]): string {
  if (months.length === 0) return 'no months';
  if (months.length === 1) return label(months[0] as string);
  if (months.length <= 3) return months.map(label).join(', ');
  // Do not describe a selection with gaps as one continuous range.
  const runs: string[][] = [];
  for (const month of months) {
    const last = runs.at(-1);
    const prev = last?.at(-1);
    if (last && prev && addMonths(prev, 1) === month) last.push(month);
    else runs.push([month]);
  }
  if (runs.length > 1) return runs.map(span).join(' and ');
  return `${label(months[0] as string)} to ${label(months.at(-1) as string)}`;
}

function coverageText(metric: Metric, requested: string[], rows: Reading[], missing: string[]) {
  const latest = metric.rows.at(-1)?.period;
  if (!latest) return `${metric.name} has no published figures.`;
  if (!rows.length)
    return `${metric.name} is unavailable for ${span(requested)}. A missing figure is not zero. The latest published month is ${label(latest)}.`;
  const available = rows.map((row) => row.period);
  const gap = missing.length ? ` No usable figure for ${span(missing)}.` : '';
  const caveat = rows.some((row) => row.status.includes('provisional'))
    ? ' Includes provisional data.'
    : '';
  const selection =
    requested.length > 1
      ? `${rows.length} of ${requested.length} requested months published (${span(available)})`
      : span(available);
  return `${metric.name} · ${selection}.${gap}${caveat}`;
}

/** A date belongs only to its own measure in "oil in May and gas in June".
 * If the sentence gives one common window, apply it to both instead. */
function perMeasure(q: string, metrics: Metric[], now: string, latest: string) {
  const own = new Map<string, Window>();
  if (metrics.length < 2) return own;
  for (const part of q.split(/\s+(?:and|versus|vs|with)\s+|[,;]/)) {
    const ids = measuresIn(part);
    if (ids.length !== 1) continue;
    const window = readWindow(part, now, latest, false);
    if (window.months.length && ids[0]) own.set(ids[0], window);
  }
  if (!metrics.every((m) => own.has(m.id))) own.clear();
  return own;
}

function unsupported(q: string) {
  if (/\b(?:tonnes?|tons?|kg|kilograms?)\b/.test(q))
    return 'Converting barrels into tonnes requires density data, which the monthly series does not provide.';
  if (
    /\b(?:standard deviation|variance|correlation|percentile|regression|cagr|volatility|seasonal\w*|forecast\w*|predict\w*|moving average|rolling|mode|exponential|weighted average|skewness|skew|compounded|logarithm\w*)\b/.test(
      q,
    )
  )
    return 'That statistical operation is unavailable. Try a monthly comparison, a mean, a total or a ranking.';
  if (
    /\b(?:flar\w*|vented|exported|imports?|reinjected|reserves|theft|capacity|quota|oil wells?|quality|grades?|emissions?|utili[sz]\w*|inventory|stock|stocks|losses|spillage|leak\w*|targets?|subsid\w*|profits?|dollars?|naira|earn\w*|revenues?|refined|refining|purchases?|pollution|recoverable|residue|untapped|seismic|vessels?|associated gas|petrol|gasoline|diesel|cng|lpg|lng|companies|offshore|onshore|density|water cut)\b/.test(
      q,
    )
  )
    return 'These national production series cannot establish that quantity.';
  return;
}

export function series(ctx: Context): AskResponse | undefined {
  const { data, now } = ctx;
  // A fractional threshold is not a calendar quarter. Only convert a fraction
  // with an explicit comparator and denominator. Keep the comparison strict.
  const fractions: Record<string, number> = {
    'a quarter': 25,
    'one quarter': 25,
    'a fifth': 20,
    'one fifth': 20,
    'a tenth': 10,
    'one tenth': 10,
    half: 50,
    'one half': 50,
    'three quarters': 75,
  };
  const q = ctx.q.replace(
    /\b(above|below|over|under|higher than|lower than|more than|less than|exceed(?:ed|s)?) (a quarter|one quarter|a fifth|one fifth|a tenth|one tenth|half|one half|three quarters) of\b/g,
    (_, comparison: string, part: string) => comparison + ' ' + fractions[part] + '% of',
  );
  const measures = measuresIn(q);
  if (!measures.length) return;
  const metrics = measures.flatMap((id) => {
    const metric = buildMetric(data, id);
    return metric ? [metric] : [];
  });
  const sources = metrics.flatMap((metric) => metric.sources);
  const common = { intent: 'series' as const, measures, sources };
  const refuse = (reason: string, title = 'A requested figure is unavailable') =>
    reply(ctx, {
      ...common,
      title,
      kind: 'not_covered',
      interpretation: reason,
      blocks: [text('Coverage', reason)],
    });
  const unsupportedReason = unsupported(q);
  if (unsupportedReason) return refuse(unsupportedReason);
  if (metrics.length !== measures.length)
    return refuse('The necessary national series or units are missing from this release.');
  const latest = metrics
    .flatMap((m) => m.rows.at(-1)?.period ?? [])
    .sort()
    .at(-1);
  if (!latest) return refuse('The selected series contain no published months.');
  const window = readWindow(
    q,
    now,
    latest,
    changing.test(q) && !highest.test(q) && !lowest.test(q) && !average.test(q) && !trend.test(q),
  );
  const commonMonth =
    metrics.length > 1 &&
    /\b(?:latest|most recent|last)\b/.test(q) &&
    /\b(?:common|shared|same month|both (?:are |were )?(?:available|reported|published)|all (?:are |were )?(?:available|reported|published)|month (?:with|for) (?:both|all))\b/.test(
      q,
    );
  if (commonMonth && !window.problem && !window.day) {
    const dates = metrics.map((m) => new Set(m.rows.map((r) => r.period)));
    const match = metrics[0]?.rows.findLast(
      (row) =>
        (!window.months.length || window.months.includes(row.period)) &&
        dates.every((set) => set.has(row.period)),
    );
    if (!match)
      return refuse(
        'The requested measures have no published month in common within this selection.',
      );
    window.months = [match.period];
  }
  const title = metrics.map((metric) => metric.name).join(' · ');
  if (window.problem) {
    if (window.choices)
      return reply(ctx, {
        ...common,
        kind: 'clarify',
        title: 'Which month?',
        interpretation: window.problem,
        options: window.choices.map((period) => ({
          label: label(period),
          question: `Show ${title} for ${label(period)}.`,
        })),
      });
    return refuse(window.problem);
  }
  if (
    /\b(?:why|reason)\b/.test(q) &&
    /\b(?:unavailable|available|absent|missing|published|unpublished|no (?:data|figures))\b/.test(q)
  )
    return refuse(
      'This snapshot can only establish publication coverage. ' +
        metrics
          .map((m) => {
            const last = m.rows.at(-1)?.period;
            return last ? m.name + ' is published through ' + label(last) + '.' : '';
          })
          .join(' ') +
        ' A blank month does not show zero output or establish the reason for a reporting gap.',
    );
  if (window.day)
    return refuse(
      `Only monthly observations are available${window.months.length ? ' for ' + span(window.months) : ''}. A monthly average cannot verify output on an individual day.`,
    );
  if (
    /\b(?:why|caused?|because|impact|reason|explain the (?:change|decline|drop|rise)|affect\w*)\b/.test(
      q,
    )
  )
    return refuse(
      `The monthly figures${window.months.length ? ' for ' + span(window.months) : ''} do not identify causes. Compare the published months to see what changed.`,
    );
  if (
    /\bdomestic gas production\b/.test(q) ||
    /^(?:show (?:me )?|what is )?(?:the )?gas[ ?!.]*$/.test(q)
  ) {
    const date = window.months.length ? ' in ' + span(window.months) : '';
    return reply(ctx, {
      ...common,
      title: 'Which gas measure?',
      kind: 'clarify',
      interpretation: 'Gross gas production and domestic gas sales measure different things.',
      options: ['Gross gas production', 'Domestic gas sales'].map((name) => ({
        label: name,
        question: `Show ${name}${date}.`,
      })),
    });
  }
  if (/\bannual\b/.test(q) && !window.months.length)
    return refuse(
      'Specify a year to calculate a total over its published months. A complete annual figure needs all twelve months.',
      'Annual aggregate unavailable',
    );

  if (/\b(?:sold|sell|selling)\b/.test(q) && !measures.some((m) => m.startsWith('domestic')))
    return refuse(
      'The production reports cannot determine total sales. For local gas purchases, ask for domestic gas sales.',
    );
  if (
    /\b(?:biggest|highest|largest|steepest|greatest|sharpest|smallest|lowest|fastest)\b.*\b(?:growth|decline|increase|rise|drop|fall|gain|loss|change|jump)\b|\b(?:growth|decline|increase|rise|drop|fall|gain|loss|change|jump)\b.*\b(?:biggest|highest|largest|steepest|greatest|sharpest|smallest|lowest|fastest)\b/.test(
      q,
    )
  )
    return refuse(
      'I can rank the production levels, but cannot yet rank the changes. Please name two months to compare.',
    );
  if (
    /\b(?:which|what|how many) months?\b.*\b(?:missing|unpublished|unavailable|no (?:data|gas|oil|crude|figures?))\b/.test(
      q,
    )
  ) {
    const blocks = metrics.map((metric) => {
      const base = data.series.find((row) => row.id === metric.id);
      const usable = new Set(metric.rows.map((r) => r.period));
      const months = window.months.length
        ? window.months
        : (base?.observations.map((r) => r.period) ?? []);
      const missing = months.filter((p) => !usable.has(p));
      return text(
        metric.name,
        months.length
          ? missing.length
            ? `No usable figure for ${missing.map(label).join(', ')}. Missing values are not zero.`
            : 'All months in this selection have published data.'
          : 'Specify the date range to check for missing values.',
      );
    });
    return reply(ctx, {
      ...common,
      title: 'Missing monthly figures',
      operation: 'describe',
      blocks,
      interpretation: 'Checking coverage of the national series in this snapshot.',
    });
  }
  const yearlyComparison =
    /\b(?:year[ -](?:on|over|to)[ -]year|yoy|same (?:month|period) (?:of )?(?:the )?(?:last|previous) year|a year earlier)\b/.test(
      q,
    );
  if (yearlyComparison) {
    if (window.months.length > 1 || metrics.length !== 1)
      return refuse(
        'For a year-on-year comparison, specify a single metric and one reporting month.',
      );
    const end = window.months[0] ?? latest;
    if (end.startsWith('2000-'))
      return refuse('The matching month of the previous year is outside the supported calendar.');
    const before = addMonths(end, -12);
    window.months = [before, end];
    const rows = metrics[0]?.rows ?? [];
    const absent = window.months.filter((p) => !rows.some((row) => row.period === p));
    if (absent.length)
      return refuse(
        `A year-on-year comparison of ${label(end)} with ${label(before)} needs matching months. No verified data for ${span(absent)}.`,
      );
  }
  if (
    /\b(?:which|what|how many) months?\b.*\bthan\b/.test(q) &&
    !threshold.test(q) &&
    window.months.length < 2
  )
    return refuse(
      'A comparison against a reference month needs a second month. Alternatively ask for the months above or below a threshold, including its unit.',
    );
  const operationId = operation(q, window, metrics);
  // No catch-all "latest" response for unidentified requests. Allow short
  // commodity prompts and words that actually ask for a measurement.
  if (
    operationId === 'latest' &&
    !/\b(?:latest|current|most recent|now|production|produc\w*|output|volumes?|sales|figures?|numbers?|data|briefing|per day|rate|how much|how many|today|levels?|amount)\b/.test(
      q,
    ) &&
    !/^(?:(?:please|show|me|national|nigeria|oil|crude|gas|gross|only|condensate|liquids|and|combined|domestic)[\s,?.!+]*)+$/.test(
      q,
    )
  )
    return refuse(
      'Please name a production measure and reporting period, or ask for the latest published month.',
    );
  if (/\bplateau\b/.test(q))
    return refuse(
      'A plateau requires a time span and a tolerance. Ask for a trend over specific months to review the changes.',
    );
  if (/\b(?:year|yr)\b/.test(q) && /\b(?:next|upcoming)\b/.test(q))
    return refuse('Future production is not available.');

  // A proposition about a named month must be tested against its peers.
  const candidate =
    window.months.length === 1 && (operationId === 'max' || operationId === 'min')
      ? window.months[0]
      : undefined;
  if (candidate) {
    const y = candidate.slice(0, 4);
    window.months = periodRange(y + '-01', y + '-12');
  }
  const sole = metrics.length === 1 ? metrics[0] : undefined;
  if (
    operationId === 'compare' &&
    sole &&
    window.months.length === 1 &&
    !sole.rows.some((row) => row.period === window.months[0])
  )
    return refuse(
      coverageText(sole, window.months, [], window.months),
      'A requested period is unavailable',
    );

  if (operationId === 'sum' && metrics.some((m) => m.unit === '%'))
    return refuse('Percentages cannot be added. Ask for the share across the full period.');
  const individual = commonMonth ? new Map<string, Window>() : perMeasure(q, metrics, now, latest);
  const blocks: Block[] = [];
  const periods: string[] = [];
  const missing: string[] = [];
  const selectedSources: string[] = [];
  let expected = 0;
  const coverage: string[] = [];
  const methods: string[] = [];
  const singles: { metric: Metric; row: Reading }[] = [];
  for (const raw of metrics) {
    const metric = operationId === 'sum' && raw.unit === 'kb/d' ? raw : convert(raw, q);
    const range = individual.get(metric.id) ?? window;
    const requested = select(metric, range, operationId, metrics.length > 1);
    const wanted = new Set(requested);
    const rows = metric.rows.filter((row) => wanted.has(row.period));
    const available = new Set(rows.map((r) => r.period));
    const gaps = requested.filter((period) => !available.has(period));
    periods.push(...available);
    selectedSources.push(...(rows.length ? rows.flatMap((r) => r.sources) : metric.sources));
    missing.push(...gaps);
    expected += requested.length;
    coverage.push(coverageText(metric, requested, rows, gaps));
    methods.push(metric.method);
    if (rows.length === 1 && rows[0]) singles.push({ metric, row: rows[0] });
    const computed = results(q, metric, rows, operationId, range.groups);
    if (
      gaps.length &&
      ['mean', 'sum', 'share', 'max', 'min', 'difference', 'rank'].includes(operationId)
    ) {
      for (const block of computed) {
        if (block.type === 'calc' || block.type === 'stat')
          block.label += ' (published months only)';
      }
    }
    blocks.push(...testLimit(q, metric, rows), ...computed);
    if (candidate) {
      const tested = rows.find((r) => r.period === candidate);
      const wins =
        tested &&
        rows.every((r) =>
          operationId === 'max' ? r.value <= tested.value : r.value >= tested.value,
        );
      const verdict = tested
        ? wins
          ? 'Yes, among the published months.'
          : 'No, another published month outranks it.'
        : 'No value is published for that month. Its rank cannot be verified.';
      blocks.push(text('Check · ' + label(candidate), verdict));
    }
    if (gaps.length && operationId === 'compare' && requested.length === 2)
      blocks.push(
        text(
          'Comparison unavailable',
          `A change in ${metric.name.toLowerCase()} requires figures for both months.`,
        ),
      );
  }
  if (!periods.length) return refuse(coverage.join(' '), 'A requested period is unavailable');
  const [a, b] = singles;
  if (
    a &&
    b &&
    metrics.length === 2 &&
    operationId === 'compare' &&
    a.row.period === b.row.period &&
    a.metric.unit === b.metric.unit
  ) {
    blocks.push(
      calc(
        'Difference',
        a.row.value - b.row.value,
        a.metric.unit,
        `${a.metric.name} minus ${b.metric.name} in ${label(a.row.period)}.`,
      ),
    );
  }
  return reply(ctx, {
    ...common,
    operation: operationId,
    sources: selectedSources,
    periods,
    title: (/\b(?:brief|briefing|memo)\b/.test(q) ? 'Briefing · ' : '') + title,
    interpretation:
      (commonMonth
        ? 'Latest month with published figures for all selected measures. '
        : operationId === 'latest'
          ? 'Latest published month for each national measure. '
          : 'National monthly data. ') + methods.join(' '),
    blocks,
    coverage: {
      text: coverage.join(' '),
      expected,
      used: periods.length,
      missing: [...new Set(missing)].sort(),
    },
  });
}

export default { priority: 60, answer: series };
