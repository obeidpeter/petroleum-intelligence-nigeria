import type { AskResponse, Context, TaggedQuestion, Block, SeriesView } from './contract.ts';
import { formatPeriods, periodRange } from '../shared/periods.ts';
import { monthsAskedFor, point, trend } from './engine/index.ts';
import { requestIntent } from './language.ts';
import { respond } from './respond/index.ts';
import { prose, noQuery, noReading, statOf } from './respond/blocks.ts';
import { figure, monthText } from './respond/words.ts';
import { spansOf } from './taggers/span.ts';

const wordsOf = (s: string) => new Set(s.split(' '));
const connectors = wordsOf(
  'what which is are there would you please can could i we do did have has was were it our the for this in of on as to a an by from and between me give show tell get prepare write make monthly nigeria nigerian data figures numbers number figure amount value latest that about over during across all year set your alone',
);
const allowed = {
  chart: wordsOf('chart plot trend graph draw line visualise visualize time series'),
  brief: wordsOf(
    'draft short concise summary brief summarise summarize changes change two sentence sentences briefing note trend',
  ),
  file: wordsOf('export download csv file save spreadsheet'),
  coverage: wordsOf('complete full available missing how months records published coverage'),
  point: wordsOf('much how'),
};
function choices(subject: 'gas' | 'price' | 'use' | 'stock', period: string, ctx: Context) {
  const labels =
    subject === 'stock'
      ? ['petrol', 'diesel', 'cooking gas', 'aviation fuel'].map((p) => 'Days of ' + p + ' stock')
      : subject === 'use'
        ? ['Gas used in the field', 'Gas utilised', 'Domestic gas sales', 'Gas to power plants']
        : subject === 'gas'
          ? ['Gross gas production', 'Domestic gas sales', 'Gas supply', 'Gas flared']
          : ['Bonny Light crude oil price', 'Petrol pump price', 'Cooking gas price'];
  return respond(
    {
      kind: 'clarify',
      title:
        subject === 'stock'
          ? 'Which product do you mean?'
          : subject === 'price'
            ? 'Which price do you mean?'
            : period
              ? 'Which gas measure do you mean?'
              : 'Which gas measure and period do you mean?',
      reading: period
        ? 'Choose a measure for ' + period + '.'
        : 'Give a month and year or choose a measure for its latest month.',
      query: noQuery,
      options: labels.map((label) => ({
        label,
        question: [label, period].filter(Boolean).join(' ') + '?',
      })),
    },
    noReading,
    ctx,
  );
}
function monthlyRows(view: SeriesView, months: string[]): Block {
  const { measure } = view;
  const rows = measure.months.filter((m) => months.includes(m.period));
  const byMonth = new Map(rows.map((m) => [m.period, m]));
  return {
    type: 'table',
    label: 'Monthly values',
    columns: [
      { label: 'Month', kind: 'month' },
      { label: measure.name, unit: measure.unit, kind: 'number', digits: measure.digits },
      { label: 'Status' },
    ],
    rows: months.map((m) => {
      const o = byMonth.get(m);
      return [m, o?.value ?? null, (o?.status ?? 'no record').replaceAll('_', ' ')];
    }),
  };
}

/** A request can only operate on one unambiguous, previously tagged public measure.
 * A missing observation stays missing, even between two available months. */
export function analyse(
  q: TaggedQuestion,
  ctx: Context,
  base: AskResponse,
): AskResponse | undefined {
  const text = q.original.toLowerCase();
  const measures = spansOf(q, 'measure'),
    times = spansOf(q, 'period');
  const stock =
    /\bstocks?\b/.test(text) &&
    !measures.some((m) => m.value.ids.length === 1 && m.value.ids[0]?.endsWith('-stock-days'));
  if (
    (!measures.length && !stock && base.query.topic !== 'demand') ||
    times.some((t) => t.value.form === 'unread') ||
    spansOf(q, 'polarity').length ||
    spansOf(q, 'place').some((s) => s.value.kind === 'state')
  )
    return;
  const usage = base.query.topic === 'demand';
  const used = new Set((usage || stock ? times : [...measures, ...times]).flatMap((s) => s.tokens));
  const words = q.tokens.filter((t) => !used.has(t.index)).map((t) => t.surface.toLowerCase());
  const rest = words.filter((w) => !connectors.has(w));
  // Stock cover needs a product. Calendar dates are not evidence of stock.
  if (
    stock &&
    times.length <= 1 &&
    (times.length || /\b(how|latest)\b/.test(text)) &&
    /^(how (many |much )?)?(days? stocks?|stocks? (days?|cover|sufficiency))$/.test(rest.join(' '))
  )
    return choices('stock', times[0]?.surface ?? '', ctx);
  // Unqualified use could mean field use, utilisation or sales. Preserve the
  // requested period without dropping extra places, sectors or qualifiers.
  if (usage)
    return times.length <= 1 &&
      /^(how much )?(natural )?gas (used?|consumed?|consumption|usage)$/.test(rest.join(' '))
      ? choices('use', times[0]?.surface ?? '', ctx)
      : undefined;
  if (
    measures.length === 2 &&
    !times.length &&
    /\b(?:difference|differ|same|distinguish|different)\b/.test(text) &&
    rest.every((w) => /^(differ(ence|ent)?|same|thing|distinguish|how|does)$/.test(w))
  ) {
    const ids = measures.map((m) => (m.value.ids.length === 1 ? m.value.ids[0] : undefined));
    const crude = ctx.measures.get('crude'),
      combined = ctx.measures.get('combined');
    if (crude && combined && ids.includes('crude') && ids.includes('combined'))
      return respond(
        {
          kind: 'answer',
          title: 'Crude oil excludes condensate. Combined production includes it.',
          reading: 'These are two different national measures.',
          query: { ...noQuery, intent: 'content', operation: 'define' },
          blocks: [crude, combined].map(({ measure }) => prose(measure.name, measure.description)),
          cites: [...crude.measure.sources, ...combined.measure.sources].map((source) => ({
            source,
          })),
          links: [
            { label: 'Crude oil', to: 'explore/crude' },
            { label: 'Oil and condensate', to: 'explore/combined' },
          ],
        },
        noReading,
        ctx,
      );
  }
  const [span] = measures;
  if (measures.length !== 1 || !span || span.value.ids.length !== 1 || times.length > 2) return;
  const view = ctx.measures.get(span.value.ids[0] ?? '');
  if (!view) return;
  const { measure } = view;
  const noun = span.surface.toLowerCase();
  const periodLabel = times.map((t) => t.surface).join(' and ');
  if (
    rest.every((w) => ['much', 'how', 'cost'].includes(w)) &&
    (noun === 'price' || noun === 'prices')
  )
    return choices('price', periodLabel, ctx);
  if (
    noun === 'gas' &&
    rest.every((w) => ['much', 'how'].includes(w)) &&
    /\b(?:number|figure|how much (?:was|is)|amount|value)\b/.test(text)
  )
    return choices('gas', periodLabel, ctx);
  if (span.value.partial || !times.length) return;
  const months = [...new Set(times.flatMap((t) => monthsAskedFor(t.value, view)))].sort();
  const from = months[0],
    to = months.at(-1);
  if (!from || !to || months.length > 360) return;
  const result = trend(view, months);
  const { points } = result;
  if (!points.length) return;
  const names = formatPeriods(months);
  const query = { ...noQuery, intent: 'series' as const, measures: [measure.id], periods: months };
  // Verify a claimed daily rate against the exact month rather than trusting the premise.
  if (
    months.length === 1 &&
    measure.unit === 'kb/d' &&
    /\b(confirm|verify|true|correct)\b/.test(text)
  ) {
    const amount = text.match(
      /\b(\d[\d,]*(?:\.\d+)?)\s*(million|thousand)?\s*barrels (?:a|per) day\b/,
    );
    const item = points[0];
    if (
      !amount?.[1] ||
      !item ||
      !rest.every((w) =>
        /^(?:confirm|verify|true|correct|million|thousand|barrels|per|day|produced|\d[\d,.]*)$/.test(
          w,
        ),
      ) ||
      (text.replace(amount[0], '').match(/\d+/g) ?? []).length > 1
    )
      return;
    const claim =
      Number(amount[1].replaceAll(',', '')) *
      (amount[2] === 'million' ? 1000 : amount[2] === 'thousand' ? 1 : 0.001);
    if (!Number.isFinite(claim)) return;
    const same = Math.abs(claim - item.value) < 1e-7;
    return respond(
      {
        kind: 'answer',
        title: measure.name + ' was ' + monthText(measure, item) + '.',
        reading: same
          ? 'The claimed rate matches the record.'
          : 'The claimed rate differs from the record.',
        query: { ...query, operation: 'point' },
        blocks: [statOf(measure, item)],
        results: [point(view, from)],
      },
      noReading,
      ctx,
    );
  }
  const intent = requestIntent(words);
  if (!intent || !rest.every((w) => allowed[intent].has(w))) return;
  if (intent === 'point') {
    const item = points[0];
    if (
      base.kind !== 'not_covered' ||
      words.includes('value') ||
      !item ||
      months.length !== 1 ||
      !words.some((w) => ['figure', 'number'].includes(w))
    )
      return;
    return respond(
      {
        kind: 'answer',
        title: measure.name + ' was ' + monthText(measure, item) + '.',
        reading: 'The national figure for ' + names + '.',
        query: { ...query, operation: 'point' },
        blocks: [statOf(measure, item)],
        results: [point(view, from)],
      },
      noReading,
      ctx,
    );
  }
  if (intent === 'coverage') {
    if (!rest.some((w) => ['complete', 'available', 'missing', 'published', 'full'].includes(w)))
      return;
    const title =
      measure.name + ' · ' + points.length + ' of ' + months.length + ' months for ' + names + '.';
    return respond(
      {
        kind: 'answer',
        title,
        reading: 'Monthly coverage for ' + names + '.',
        query: { ...query, operation: 'list' },
        blocks: [
          prose('Available months', formatPeriods(result.used) + '.'),
          ...(result.missing.length
            ? [prose('Missing months', formatPeriods(result.missing) + '.')]
            : []),
        ],
        results: months.map((m) => point(view, m)),
      },
      noReading,
      ctx,
    );
  }
  if (!rest.length || periodRange(from, to).length !== months.length) return;
  if (
    intent === 'chart' &&
    (months.length < 2 || !/\b(chart|plot|graph|visualise|visualize)\b/.test(text))
  )
    return;
  if (intent === 'file' && !/\b(csv|file|spreadsheet|download)\b/.test(text)) return;
  if (intent === 'brief' && !/\b(brief|briefing|summary|summari[sz]e)\b/.test(text)) return;
  const series = encodeURIComponent(measure.id);
  const filter = 's=' + series + '&from=' + from + '&to=' + to;
  const links = [
    { label: 'Open chart for ' + names, href: '/explore?' + filter },
    { label: 'Download CSV with sources', href: '/api/series.csv?' + filter },
  ];
  if (intent === 'file') links.reverse();
  const blocks: Block[] = [];
  const first = points[0]!,
    last = points.at(-1)!;
  if (intent === 'brief') {
    const fact =
      first === last
        ? measure.name + ' was ' + monthText(measure, first)
        : measure.name +
          ' went from ' +
          monthText(measure, first) +
          ' to ' +
          monthText(measure, last);
    const change =
      result.value === null
        ? ''
        : ', a change of ' +
          figure(result.value, measure.unit, measure.digits) +
          (result.percent === undefined ? '' : ' (' + figure(result.percent, '%', 2) + ')');
    const status = result.statuses.join(' and ');
    blocks.push(
      prose(
        'Briefing',
        fact +
          change +
          '. The ' +
          status +
          ' figures cover ' +
          points.length +
          ' of ' +
          months.length +
          ' requested ' +
          (months.length === 1 ? 'month' : 'months') +
          '.',
      ),
    );
  }
  blocks.push(monthlyRows(view, months));
  const answer = respond(
    {
      kind: 'answer',
      title: (intent === 'brief' ? 'Briefing on ' : '') + measure.name + ' · ' + names,
      reading: 'Monthly observations for ' + names + '.',
      query: {
        ...query,
        periods: [...result.used],
        operation: months.length === 1 ? 'point' : months.length === 2 ? 'compare' : 'trend',
      },
      blocks,
      results: months.map((m) => point(view, m)),
    },
    noReading,
    ctx,
  );
  return { ...answer, links };
}
