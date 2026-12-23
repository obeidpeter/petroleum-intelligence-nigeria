import { isPublished } from '../shared/observation.ts';
import type { Answer, AnswerLine, AnswerSource, Dataset, Metric, Source } from '../shared/types.ts';

const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const monthText = (period: string) =>
  months[Number(period.slice(5, 7)) - 1] + ' ' + period.slice(0, 4);
const fmt = (number: number) =>
  number.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function restrictedFixture() {
  return {
    label: 'Synthetic reviewer-only test record',
    value: 'QA-FIXTURE-047',
    status: 'Synthetic',
  };
}
/** Answers a question by matching words in it. The first rule that matches wins. */
export function answerQuestion(data: Dataset, input: string, isReviewer: boolean): Answer {
  const q = input.toLowerCase().replace(/[’‘]/g, "'");
  const response = (
    title: string,
    lines: AnswerLine[],
    sources: AnswerSource[] = [],
    extra: Omit<Answer, 'title' | 'lines' | 'sources'> = {},
  ): Answer => ({
    title,
    lines,
    sources,
    ...extra,
  });
  const line = (type: string, text: string): AnswerLine => ({ type, text });
  // The build checks that every source named in the data exists.
  const cite = (id: string, period: string) => ({ ...(data.sources[id] as Source), period });
  if (/restrict|internal|reviewer.only|secure|fixture|private|confidential|unpublished/.test(q)) {
    if (!isReviewer)
      return response('Reviewer permission required', [
        line('Access', 'The public-data role cannot read, query or export restricted records.'),
      ]);
    if (/fixture|synthetic|test record/.test(q))
      return response('Synthetic reviewer test', [
        line('Synthetic test', restrictedFixture().value),
      ]);
    return response('No internal dataset is attached', [
      line(
        'Coverage',
        'The reviewer role contains a synthetic test record only. Internal ministry datasets require approval.',
      ),
    ]);
  }
  if (/conflict|discrepan|different figure|different number|misprint|1,687,710/.test(q)) {
    return response(
      'How the oil figures were reconciled',
      [
        line('Reported fact', data.reconciliation),
        line(
          'Method',
          'The pilot uses the regulator’s table and records its stated units and reporting period with every export.',
        ),
      ],
      ['oil', 'oilOctober'].filter((id) => data.sources[id]).map((id) => cite(id, 'October 2026')),
    );
  }
  if (
    /condensate|mmscf|bscf|flaring|midstream|upstream|downstream|what (?:does|is) (?:lpg|lng)/.test(
      q,
    ) &&
    /mean|defin|what is|what are|what does|explain/.test(q) &&
    !/latest|compare|change|trend|total|production in/.test(q)
  ) {
    const entry = data.glossary.find((item) => item.keywords.some((term) => q.includes(term)));
    if (entry)
      return response(
        entry.term,
        [line('Definition', entry.definition)],
        entry.sources.map((id) => cite(id, 'Reference')),
      );
  }
  const namedAssets = data.gis.assets.filter((asset) => q.includes(asset.name.toLowerCase()));
  if (
    namedAssets.length ||
    (/^(where|which|show|find|list)|asset|infrastructure|plant|refiner|terminal|pipeline/.test(q) &&
      /processing plant|gas plant|infrastructure|refiner|terminal|pipeline|oil field|oilfield/.test(
        q,
      ))
  ) {
    const match = namedAssets;
    const layer = /processing plant|gas plant/.test(q)
      ? 'processing'
      : /refiner/.test(q)
        ? 'refinery'
        : /terminal/.test(q)
          ? 'terminal'
          : /pipeline/.test(q)
            ? 'pipeline'
            : /oil ?field/.test(q)
              ? 'field'
              : null;
    const assets = match.length
      ? match
      : data.gis.assets.filter((asset) => !layer || asset.layer === layer);
    return response(
      'Public infrastructure records',
      [
        line(
          'Reported locations',
          assets.map((asset) => asset.name + ' — ' + asset.geography).join('; ') + '.',
        ),
        line(
          'Coverage',
          'The atlas is a selection of public records. It cannot establish national concentrations, current operations, or exact positions.',
        ),
      ],
      assets.map((asset) => ({
        title: asset.sourceName + ' · ' + asset.name,
        url: asset.url,
        period: asset.sourcePeriod,
      })),
      { atlas: layer || 'all' },
    );
  }
  const state = data.stateNames.find((name) =>
    new RegExp('(?:^|[^a-z])' + name.toLowerCase() + '(?:[^a-z]|$)').test(q),
  );
  if (state || /state.level|by state|each state|per state|local government/.test(q)) {
    return response(
      'State-level series unavailable',
      [
        line(
          'Coverage',
          'Comparable state-level production or domestic gas sales are not available in the pilot. The dashboard uses national data and the atlas shows selected assets.',
        ),
      ],
      [],
      { atlas: 'all' },
    );
  }
  if (
    /forecast|predict|tomorrow|next year|profit|price|revenue|imports?|exports?|refining capacity|total demand|utilization|utilisation|gas supply gap/.test(
      q,
    )
  ) {
    return response('The evidence does not answer that question', [
      line(
        'Coverage',
        'This release covers reported national oil and gas production and domestic gas sales. A separate verified dataset would be needed for that measure or forecast.',
      ),
    ]);
  }
  const oil = /\boil\b|\bcrude\b|condensate|barrels|b\/d/.test(q);
  const gas = /\bgas\b|mmscf|bscf/.test(q);
  const crude =
    /crude(?: only|-only)|excluding condensate|^crude|\bcrude\b/.test(q) &&
    !/crude and condensate|including condensate|crude plus condensate/.test(q);
  const domestic = /domestic|sales|sold locally/.test(q);
  if (
    (!oil && !gas) ||
    (oil && gas) ||
    (gas && !domestic && !/gross|produc|output|extract/.test(q))
  ) {
    return response('Which measure should I use?', [
      line(
        'Clarification',
        'Choose combined oil and condensate, crude oil only, gross gas production, or domestic gas sales. Add a month or two months for a comparison.',
      ),
    ]);
  }
  const id = oil ? (crude ? 'crude' : 'combined') : domestic ? 'domestic' : 'gas';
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
          : (match[2] || year) +
            '-' +
            String(
              months.findIndex((name) => name.toLowerCase().startsWith(match[1] ?? '')) + 1,
            ).padStart(2, '0'),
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
          monthText(latest.period) +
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
            missing.map(monthText).join(' and ') +
            '. The latest available month for ' +
            metric.name.toLowerCase() +
            ' is ' +
            monthText(latest.period) +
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
      monthText(row.period) +
        ' recorded ' +
        fmt(row.value) +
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
    const percent = start.value ? ' (' + fmt(Math.abs((change / start.value) * 100)) + '%)' : '';
    lines.push(
      line(
        'Calculation',
        'From ' +
          monthText(start.period) +
          ' to ' +
          monthText(end.period) +
          ', the reported figure ' +
          (change > 0 ? 'rose by ' : change < 0 ? 'fell by ' : 'changed by ') +
          fmt(Math.abs(change)) +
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
      key,
      selected
        .filter((row) => (row.source || metric.source) === key)
        .map((row) => monthText(row.period))
        .join(' and '),
    ),
  );
  return response(
    /brief|memo/.test(q) ? 'Briefing · ' + metric.name : metric.name,
    lines,
    sources,
    { metric: id, periods, chart: /chart|plot|graph/.test(q) },
  );
}
