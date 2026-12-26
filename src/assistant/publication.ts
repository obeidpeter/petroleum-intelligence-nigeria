// A figure in a named report is a separate observation. In particular, a
// complete run of monthly observations is never evidence of that figure.
import { convert, digitsFor, perDay, readUnit } from '../shared/conversion.ts';
import { withoutNoise, type AnnualFigure } from '../shared/measures.ts';
import { daysInMonth, formatPeriod, periodRange } from '../shared/periods.ts';
import type { AskResponse, Block, Context, SeriesView, TaggedQuestion } from './contract.ts';
import { collect, overall, point } from './engine/index.ts';
import { monthsOf, rowsOf } from './intents/reconciliation/reply.ts';
import { readAndTag } from './pipeline.ts';
import { noQuery, noReading, prose, statOf } from './respond/blocks.ts';
import { respond } from './respond/index.ts';
import { storedInputs } from './respond/inputs.ts';
import { figure } from './respond/words.ts';
import { amountsIn, type WrittenAmount } from './taggers/units/read.ts';
import { spansOf, tokensOf } from './taggers/span.ts';

const publicationName = /\b(?:annual reports?|reconciled)\b/i;
const bothPublications =
  /\b(?:both|two) (?:of the )?(?:nuprc[’']?s? )?(?:publication series|publications|sets of figures|sources)\b/i;
const revision =
  /\b(?:revisions?|revise[ds]?|(?:sheet|issue) (?:change[ds]?|update[ds]?)|original(?:ly)?|first published|corrected|before correction|restated)\b/i;
const monthly = /\b(?:monthly|months|bulletins?)\b/i;
const compare =
  /\b(?:compar\w+|versus|vs|against|differ\w*|discrepancy|gap|match\w*|agree\w*|higher|lower|more|less|same|both)\b/i;

// Apart from the measure, date and unit, only words about the two publications
// may be consumed. A second subject, place, amount or unrecognised owner stops it.
const framing = new Set(
  (
    'the a an in on for about according to from of as at per and or by its this it that with ' +
    'what which is are did do does was were has have how much many can could you i we me please ' +
    'print prints printed give given gives gave show shows shown say says said list lists listed record records recorded ' +
    'report reports reported publish published put puts quote quotes find tell need want using based ' +
    'nuprc nigeria nigerian national official annual yearly reconciled year total totals sum combined average mean ' +
    'volume volumes amount quantity figures figure numbers number rate alone only data table tables file files ' +
    'monthly bulletin bulletins series twelve months add up adds added together across all ' +
    'compare compares compared comparison versus vs against differ differs difference differences ' +
    'between match matches same gap agree agrees discrepancy higher lower more less than both percentage percent'
  ).split(' '),
);

// Source details identify a release of the series, not a second publisher.
function releaseCites(view: SeriesView, periods: string[], ctx: Context) {
  const idsOfInputs = storedInputs(view.measure.id, ctx.measures);
  const original = ctx.data.series.filter((s) => idsOfInputs.includes(s.id));
  const ids = new Set(
    original
      .flatMap((s) => s.observations)
      .flatMap((o) => (periods.includes(o.period) && o.release ? [o.release] : [])),
  );
  return ctx.data.releases
    .filter(
      (r) => ids.has(r.id) && periods.some((p) => view.points.get(p)?.sources.includes(r.source)),
    )
    .map((r) => ({ source: r.source, locator: r.title }));
}

function accounted(q: TaggedQuestion, extra?: RegExp, claim?: WrittenAmount) {
  const consumed = new Set(
    tokensOf(
      q.spans.filter((s) => s.type === 'measure' || s.type === 'period' || s.type === 'unit'),
    ),
  );
  return q.tokens.every((t) => {
    const word = t.surface.toLowerCase().replace(/[’']s$/, '');
    return (
      (!t.possessive || /^(nuprc|nigeria|nmdpra)$/.test(word)) &&
      (consumed.has(t.index) ||
        framing.has(word) ||
        !!extra?.test(word) ||
        !!(claim && t.index >= claim.start && t.index < claim.end))
    );
  });
}

// Requests for one edition of the monthly series. A revision needs the
// verified earlier figure in the observation note as well as the current row.
function monthlyReading(
  q: TaggedQuestion,
  view: SeriesView,
  time: string,
  ctx: Context,
  periods = monthsOf(time),
  issue?: string,
) {
  const { measure: m } = view;
  const text = q.original;
  const revised = revision.test(text);
  const single = periods.length === 1;
  // A reader may quote an earlier value and name a later issue. Both are
  // constraints. Only consume the amount if it matches the revision note.
  const claims = revised ? amountsIn(q, tokensOf(spansOf(q, 'period'))) : [];
  const claim = claims[0];
  if (claims.length > 1 || (claim && claim.unit !== m.unit)) return;
  if (
    issue &&
    !releaseCites(view, periods, ctx).some((c) => c.locator.includes(formatPeriod(issue)))
  )
    return;
  const owner = m.sources.map((id) => ctx.data.sources.find((s) => s.id === id)?.publisherId);
  const publisher = /\bnuprc\b/i.test(text)
    ? 'nuprc'
    : /\bnmdpra\b/i.test(text)
      ? 'nmdpra'
      : undefined;
  if (
    (!revised && (m.quantity === 'share' || m.quantity === 'price' || m.quantity === 'count')) ||
    (publisher && !owner.every((p) => p === publisher)) ||
    (/\bnuprc\b/i.test(text) && /\bnmdpra\b/i.test(text)) ||
    !accounted(
      q,
      revised
        ? /^(?:trace|through|original|originally|corrected|before|after|correction|revise|revised|revises|revision|revisions|first|initial|change|changes|changed|update|updated|issue|issues|versions|restated|nmdpra|history|fact|sheet|sheets|now|down|old|new|rates|direction)$/
        : /^(?:if|get|provisional|status|nmdpra|firm|final)$/,
      claim,
    )
  )
    return;
  if (
    !single &&
    (revised ||
      /\b(?:status|provisional|firm|final|by month|monthly average|average monthly)\b/i.test(
        text,
      ) ||
      !/\b(?:sum|total|add|added|adds|twelve|average|mean)\b/i.test(text))
  )
    return;
  if (
    /\b(?:under|over|more|less|higher|lower|compared?|against|vs|versus|difference|side by side)\b/i.test(
      text,
    )
  )
    return;
  if (m.id === 'gas' && !/\b(?:gross|produc\w*|output)\b/i.test(text)) return;
  const units = spansOf(q, 'unit');
  if (
    units.some(
      (s) =>
        s.value.unsupported ||
        (s.value.unit ? convert(1, s.value.unit, m.unit) !== 1 : m.quantity !== 'rate'),
    ) ||
    (/\b(?:total|sum|add)\b/i.test(text) && m.quantity !== 'volume') ||
    (/\b(?:average|mean|rate)\b/i.test(text) && m.quantity === 'volume')
  )
    return;
  const evidence = single ? point(view, time) : overall(view, periods, ctx);
  if (evidence.value === null || evidence.missing.length) return;
  const date = single ? formatPeriod(time) : time;
  const label = m.name + ' for ' + date;
  const digits = !single && m.unit === 'kb/d' ? 3 : m.digits;
  const result = figure(evidence.value, m.unit, digits);
  const blocks: Block[] = [];
  let title = label + ' · ' + result;
  if (single) {
    const observation = evidence.points[0]!;
    if (revised) {
      const note = observation.revisionNote;
      const initial = /^First published as ([\d,]+(?:\.\d+)?) (.+?)\.(?: |$)/.exec(note ?? '');
      if (observation.status !== 'revised' || !initial || initial[2] !== m.unit)
        return respond(
          {
            kind: 'not_covered',
            title: 'No revision history for ' + label,
            reading: 'The request is for a previous edition of the monthly figure.',
            query: {
              ...noQuery,
              intent: 'reconciliation',
              operation: 'describe',
              measures: [m.id],
              periods,
            },
            blocks: [
              prose(
                'Revision history',
                'There is no verified earlier figure for this month in the series.',
              ),
            ],
            cites: releaseCites(view, periods, ctx),
          },
          noReading,
          ctx,
        );
      const original = Number(initial[1]!.replaceAll(',', ''));
      if (!Number.isFinite(original) || (claim && claim.value !== original)) return;
      if (issue && !note?.includes(formatPeriod(issue))) return;
      const first = figure(original, m.unit, m.digits);
      const difference = withoutNoise(observation.value - original);
      const direction = difference > 0 ? 'up' : difference < 0 ? 'down' : 'unchanged';
      const confirmation = issue && claim && difference !== 0 ? 'Yes. ' : '';
      title = confirmation + label + ' · first published as ' + first + ', revised to ' + result;
      if (difference !== 0)
        title += ' (' + direction + ' by ' + figure(Math.abs(difference), m.unit, digits) + ')';
      else title += ' (unchanged)';
      blocks.push({
        type: 'stat',
        label: 'First publication',
        value: original,
        unit: m.unit,
        digits: m.digits,
        period: time,
      });
    }
    blocks.push(statOf(m, observation, revised ? 'Revised figure' : m.name));
    if (!revised) title += ' (' + observation.status + ')';
  } else {
    const days = periods.reduce((a, p) => a + daysInMonth(p), 0);
    const method = m.quantity === 'rate' ? 'Day-weighted mean' : 'Sum';
    blocks.push({
      type: 'calc',
      label: method + ' of monthly figures',
      text: method + ' over ' + periods.length + ' months (' + days + ' days).',
      value: evidence.value,
      unit: m.unit,
      digits,
    });
  }
  return respond(
    {
      kind: 'answer',
      title,
      reading: label + ' in the monthly series.',
      query: {
        ...noQuery,
        intent: revised ? 'reconciliation' : 'series',
        operation: single ? 'point' : m.quantity === 'rate' ? 'mean' : 'sum',
        measures: [m.id],
        periods,
      },
      blocks,
      results: [evidence],
      cites: releaseCites(view, periods, ctx),
    },
    noReading,
    ctx,
  );
}

// A two-year comparison has four independent inputs. Aggregating all 24
// months into a single result would conceal opposite changes between sources.
function changesInBoth(q: TaggedQuestion, view: SeriesView, years: string[], ctx: Context) {
  const { measure: m } = view;
  if (
    !accounted(
      q,
      /^(?:trend|change|changes|changed|rise|rose|fall|fell|increase|decrease|up|down|under|publication|publications|sources|sets|percentages|move|direction)$/,
    ) ||
    spansOf(q, 'unit').some((s) => s.value.unit !== m.unit) ||
    !years.every((y) => q.original.includes(y)) ||
    years[0]! >= years[1]! ||
    !/\b20\d\d (?:to|and|versus|vs) 20\d\d\b/i.test(q.original) ||
    (m.quantity !== 'share' && /\b(?:percentages?|percent)\b|%/i.test(q.original)) ||
    (m.id === 'gas' && !/\b(?:gross|produc\w*|output)\b/i.test(q.original))
  )
    return;
  const rows = years.flatMap((year) => {
    const periods = monthsOf(year);
    const annual = reportFigure(view, year, ctx);
    const series = overall(view, periods, ctx);
    if (
      !annual ||
      !annual.cites.length ||
      !annual.cites.every(
        (c) =>
          c.locator &&
          /^nuprc-annual-report-20\d\d$/.test(c.source) &&
          ctx.data.sources.some((s) => s.id === c.source && s.publisherId === 'nuprc'),
      ) ||
      series.value === null ||
      series.missing.length
    )
      return [];
    return [{ annual, series, monthly: series.value, year, periods }];
  });
  const [first, last] = rows;
  if (!first || !last) return;
  const digits = m.quantity === 'share' ? 1 : m.digits;
  const change = (a: number, b: number) =>
    a === b
      ? 'stayed at ' + figure(a, m.unit, digits)
      : (b > a ? 'rose' : 'fell') +
        ' from ' +
        figure(a, m.unit, digits) +
        ' to ' +
        figure(b, m.unit, digits);
  const label = m.name + ' from ' + first.year + ' to ' + last.year;
  const periods = rows.flatMap((r) => r.periods);
  const guide = ctx.data.guide.find(
    (g) => g.id === (m.unit === 'kb/d' ? 'methods-oil' : 'methods-gas'),
  );
  return respond(
    {
      kind: 'answer',
      title: label,
      reading: 'The two years compared separately in the monthly series and annual reports.',
      query: {
        ...noQuery,
        intent: 'reconciliation',
        operation: 'compare',
        measures: [m.id],
        periods,
        entities: guide ? ['guide/' + guide.id] : [],
      },
      blocks: [
        prose(
          'Change by source',
          'The monthly series ' +
            change(first.monthly, last.monthly) +
            '. The annual report figure ' +
            change(first.annual.value, last.annual.value) +
            '.',
        ),
        {
          type: 'table',
          label: 'Figures by publication',
          columns: [
            { label: 'Year' },
            ...['Monthly series', 'Annual report'].map((label) => ({
              label,
              kind: 'number' as const,
              unit: m.unit,
              digits: m.digits,
            })),
          ],
          rows: rows.map((r) => [r.year, r.monthly, r.annual.value]),
        },
      ],
      results: rows.map((r) => r.series),
      cites: [...rows.flatMap((r) => r.annual.cites), ...releaseCites(view, periods, ctx)],
      links: guide ? [{ label: guide.title, to: 'guide/' + guide.id }] : [],
    },
    noReading,
    ctx,
  );
}

function reportFigure(view: SeriesView, time: string, ctx: Context): AnnualFigure | undefined {
  const { measure: m } = view;
  const year = Number(time.slice(0, 4));
  const report = m.annual?.find((item) => item.year === year);
  if (time.length === 4) return report;

  // Only use an actual monthly report entry, never the annual average.
  if (m.unit === 'kb/d') {
    const table = ctx.data.tables.find((t) => t.id === 'oil-' + year + '-reconciled');
    if (!table) return;
    const column = (m.id === 'combined' ? 'total' : m.id) + '-reconciled';
    if (!table.columns.some((c) => c.id === column && c.unit === m.unit)) return;
    const locator = formatPeriod(time);
    const row = rowsOf(table.id, ctx).find((r) => r.month === locator);
    const value = row?.[column];
    if (typeof value === 'number')
      return {
        year,
        value,
        cites: [{ source: table.source, locator: 'Reconciled production, ' + locator }],
      };
  }
  // A few monthly flaring figures are recorded explicitly in checked notes.
  if (m.id === 'gas-flared' && m.unit === 'MMSCF' && report) {
    const note = view.points.get(time)?.note ?? '';
    const match = /^NUPRC[’']s (20\d\d) annual report gives ([\d,]+(?:\.\d+)?) MMSCF\b/.exec(note);
    if (match && Number(match[1]) === year)
      return { ...report, value: Number(match[2]!.replaceAll(',', '')) };
  }
}

export function publication(
  question: string,
  base: AskResponse,
  ctx: Context,
  ask: (s: string) => AskResponse,
): AskResponse | undefined {
  const gasBalance = /\b(?:annual|year[ -]end) (?:natural )?gas (?:balance|accounts?)\b/i;
  const oilBalance = /\b(?:annual|year[ -]end) oil (?:balance|accounts?)\b/i;
  const paired =
    /\b(?:annual (?:and|versus|vs|against) monthly|monthly (?:and|versus|vs|against) annual)\b/i;
  const annualRequest =
    publicationName.test(question) ||
    bothPublications.test(question) ||
    gasBalance.test(question) ||
    oilBalance.test(question) ||
    paired.test(question) ||
    (/\b(?:annual|year[ -]end) (?:accounts?|reports?|figures|tables?)\b/i.test(question) &&
      monthly.test(question));
  // A plain point may have silently discarded a leading 'before revision'.
  const earlierPoint =
    base.kind === 'answer' &&
    base.query.operation === 'point' &&
    revision.test(question) &&
    /\b(?:before|original|originally|initial|first|trace|corrected)\b/i.test(question);
  if (
    (!annualRequest &&
      ((!earlierPoint && base.kind !== 'not_covered') ||
        (!monthly.test(question) && !revision.test(question)))) ||
    base.kind === 'denied' ||
    base.query.intent === 'restricted' ||
    base.kind === 'clarify' ||
    base.kind === 'help' ||
    base.query.topic
  )
    return;
  // Keep the existing guide, calendar, definition and claim readers.
  if (
    (!/\b(?:gas|flar\w*|oil|crude|condensate|shrinkage|ag|nag)\b/i.test(question) &&
      !revision.test(question)) ||
    /\b(?:deadline|due|meaning|define|why|which months|what is reconciliation|for (?:my|our|an) annual report)\b/i.test(
      question,
    )
  )
    return;
  const balance = gasBalance.test(question) ? 'gas' : oilBalance.test(question) ? 'oil' : undefined;
  // A publication cue in one sentence can constrain a measure in the next.
  // Keep the full question for tagging, including any names in either clause.
  question = question
    .replace(
      /^(?:i(?:[’']m| am)|we(?:[’']re| are)) (?:checking|reviewing|looking at|reading) /i,
      '',
    )
    .replace(gasBalance, 'annual report')
    .replace(oilBalance, 'annual report')
    .replace(/\b(?:annual|year[ -]end) (?:accounts?|figures|tables?)\b/i, 'annual report')
    .replace(/\bwhich one (?=(?:was|is) (?:higher|lower|larger|smaller)\b)/i, 'which ')
    .replace(
      /\b(?:on|using) (?:a |the )?monthly (file|table|report|series) basis\b/i,
      'using the monthly $1',
    )
    .replace(/\b(?:comes?|came|amounts?|amounted) to (?=how (?:many|much)\b)/i, 'in total ')
    .replace(
      /([.?!]\s+)(?:please )?use (?=(?:mmscf|bscf|kb\/d|b\/d|barrels|million|thousand|billion)\b)/i,
      '$1in ',
    )
    .replace(/\bwhat[’']s\b/i, 'what is')
    .replace(
      /\b(?:the )?(?:Nigerian Upstream Petroleum Regulatory Commission|Commission)(?=[’']s | annual report)/i,
      'NUPRC',
    )
    .replace(/\b(?:NAG|AG)\b(?!\s+(?:gas|production|output))/g, (a) =>
      a === 'NAG' ? 'non-associated gas production' : 'associated gas production',
    )
    .replace(
      /\b(?:natural )?gas (?:did|do) (?:the )?producers use (?:in|on) (?:the )?field\b/i,
      'gas used in the field',
    )
    .replace(/\bmade it into\b/i, 'listed in')
    .replace(/\bfrom (?=(?:the )?(?:nuprc[’']?s? )?20\d\d (?:nuprc )?annual report)/i, 'in ')
    .replace(/\bside[ -]by[ -]side\b/i, 'compared');
  const places = [...question.matchAll(/\b(table|page) (\d+(?:\.\d+)?)\b/gi)];
  if (places.length && !annualRequest) return;
  const unavailable = (reason: string, measures: string[] = [], periods: string[] = []) =>
    respond(
      {
        kind: 'not_covered',
        title: 'No matching annual report figure',
        reading: 'The request is for a figure from a particular publication.',
        query: { ...noQuery, intent: 'reconciliation', operation: 'describe', measures, periods },
        blocks: [prose('Publication', reason)],
      },
      noReading,
      ctx,
    );
  const unsupported = () =>
    annualRequest &&
    base.kind === 'answer' &&
    (base.query.intent === 'series' || base.query.intent === 'reconciliation')
      ? unavailable('I could not verify this measure, period and scope in the requested report.')
      : undefined;
  if (
    /\b(?:cbn|nnpc|opec|jodi|world bank|central bank|satellite|nbs)\b/i.test(question) ||
    (annualRequest && /\bnmdpra\b/i.test(question))
  )
    return unsupported();
  // The year on the cover and the year in the table need not be the same.
  const edition =
    /\b(?:(20\d\d) (?:nuprc[’']?s? )?annual report|annual report (?:for )?(20\d\d))\b/i.exec(
      question,
    );
  const reportYear = edition?.[1] ?? edition?.[2];
  const years = question.match(/\b20\d\d\b/g) ?? [];
  const twoSeries =
    years.length === 2 &&
    !edition &&
    (bothPublications.test(question) || (annualRequest && monthly.test(question)));
  const revisionIssue =
    !annualRequest &&
    years.length === 2 &&
    revision.test(question) &&
    /\b(?:issue|sheet)\b/i.test(question);
  if (
    !years.length ||
    years.length > 2 ||
    (years.length === 2 && !edition && !twoSeries && !revisionIssue)
  )
    return unsupported();
  const excludeMonthly =
    /\b(?:not|rather than|instead of) (?:the )?(?:sum of (?:the )?)?monthly (?:series|figures|reports?|bulletins?|files?|table|totals?|sum)[.?!]?$/i;
  const onlyReport =
    excludeMonthly.test(question) ||
    /\b(?:annual report (?:only|alone)|only (?:from |in |the )*(?:nuprc[’']s )?(?:20\d\d )?annual report)\b/i.test(
      question,
    );
  const text = (
    years.length === 2 && edition ? question.replace(edition[0], 'annual report') : question
  )
    .replace(excludeMonthly, '')
    .replace(/\b(?:table|page) \d+(?:\.\d+)?\b/gi, '')
    .replace(
      /\bgas ((?:did|does) (?:the )?(?:nuprc[’']?s? )?(?:20\d\d )?annual report (?:say|report|show) (?:was|is)) (flared|utili[sz]ed|exported|produced)\b/i,
      'gas $2 $1',
    )
    .replace(/\b12 (?=monthly|months\b)/i, 'twelve ')
    .replace(
      /\bgas (?:did|does) nuprc (?:list|report|give|show) as (flared|utili[sz]ed|exported)\b/i,
      'gas $1',
    );
  const q = readAndTag(text, ctx);
  const measures = spansOf(q, 'measure');
  const [id, ...rest] = new Set(measures.flatMap((s) => s.value.ids));
  const view = id && ctx.measures.get(id);
  if (
    !view ||
    (annualRequest && !view.measure.annual) ||
    rest.length ||
    measures.some((s) => s.value.partial) ||
    spansOf(q, 'place').length ||
    spansOf(q, 'topic').length
  )
    return unsupported();
  const m = view.measure;
  if (balance && m.group !== (balance === 'gas' ? 'Gas' : 'Oil production')) return unsupported();
  const dates = spansOf(q, 'period');
  if (revisionIssue) {
    if (dates.length !== 2) return;
    const covers = dates.filter((s) =>
      /^(?:nmdpra )?(?:fact )?(?:sheet|issue)\b/.test(
        q.tokens
          .slice(s.end, s.end + 3)
          .map((t) => t.text)
          .join(' '),
      ),
    );
    const cover = covers[0]?.value;
    const reading = dates.find((s) => s !== covers[0])?.value;
    if (
      covers.length !== 1 ||
      cover?.form !== 'month' ||
      reading?.form !== 'month' ||
      cover.month < reading.month
    )
      return;
    return monthlyReading(q, view, reading.month, ctx, [reading.month], cover.month);
  }
  if (twoSeries) {
    const endpoints =
      dates.length === 1 && dates[0]?.value.form === 'span'
        ? dates[0].value.ends
        : dates.map((d) => d.value);
    if (
      places.length ||
      endpoints?.length !== 2 ||
      !endpoints.every(
        (p, i) => p.form === 'span' && p.from === years[i] + '-01' && p.to === years[i] + '-12',
      )
    )
      return unsupported();
    return changesInBoth(q, view, years, ctx) ?? unsupported();
  }
  const period = dates[0]?.value;
  if (
    !annualRequest &&
    dates.length === 1 &&
    period?.form === 'span' &&
    /^Q[1-4] 20\d\d$/.test(period.label ?? '') &&
    period.from !== 'first' &&
    period.to !== 'latest' &&
    !revision.test(text)
  ) {
    const quarters = periodRange(period.from, period.to);
    if (quarters.length === 3) return monthlyReading(q, view, period.label!, ctx, quarters);
    return;
  }
  const time =
    period?.form === 'month'
      ? period.month
      : period?.form === 'span' && /^20\d\d$/.test(period.label ?? '')
        ? period.label
        : undefined;
  if (
    !time ||
    dates.length !== 1 ||
    !text.includes(time.slice(0, 4)) ||
    /\b(?:from|through|until|to|since|before|after) (?:the year )?20\d\d\b(?! (?:nuprc )?annual report)/i.test(
      text,
    )
  )
    return unsupported();
  if (!annualRequest) {
    const reply = monthlyReading(q, view, time, ctx);
    return (
      reply ??
      (earlierPoint
        ? respond(
            {
              kind: 'not_covered',
              title: 'No matching revision record',
              query: noQuery,
              reading: 'An earlier publication was requested.',
              blocks: [
                prose(
                  'Revision history',
                  'The requested revision, publisher or scope could not be verified.',
                ),
              ],
            },
            noReading,
            ctx,
          )
        : undefined)
    );
  }
  const periods = monthsOf(time);
  const units = spansOf(q, 'unit');
  const comparison = monthly.test(text) || compare.test(text);
  if (
    (comparison && onlyReport) ||
    /\b(?:by state|states|company|operator|day by day|confidential|private|unreleased|unpublished)\b/i.test(
      text,
    ) ||
    !accounted(q, comparison && monthly.test(text) ? /^two$/ : undefined) ||
    /\b(?:by month|each month|monthly average|average monthly)\b/i.test(text) ||
    (monthly.test(text) && !compare.test(text) && !/\b(?:and|sum|adds?)\b/i.test(text)) ||
    (!comparison && /(?:\b(?:percent|percentage)\b|%)/i.test(text) && m.unit !== '%')
  )
    return unsupported();
  if (m.id === 'gas' && !/\b(?:gross|produc\w*|output)\b/i.test(text)) {
    // Keep the publication and the year on every suggested question.
    if (time.length !== 4 || comparison || units.length) return unsupported();
    const choice = ask('Which gas figure in ' + time + '?');
    const options = choice.options?.flatMap(({ label }) => {
      const entry = [...ctx.measures.values()].find((v) => v.measure.name === label);
      const row = entry?.measure.annual?.find((r) => String(r.year) === time);
      if (
        !row ||
        !row.cites.every((c) => c.source === 'nuprc-annual-report-' + (reportYear ?? time))
      )
        return [];
      return [{ label, question: label + ' in ' + time + ' according to the annual report?' }];
    });
    return options && options.length > 1
      ? respond(
          {
            kind: 'clarify',
            title: 'Which gas figure do you mean?',
            reading: 'The report contains several gas measures for ' + time + '.',
            query: noQuery,
            options,
          },
          noReading,
          ctx,
        )
      : unsupported();
  }
  const item = reportFigure(view, time, ctx);
  const source = item?.cites[0]?.source;
  if (
    !item ||
    !source ||
    places.some(
      (match) =>
        !item.cites.some((c) =>
          c.locator
            .toLowerCase()
            .split(/[, :]+/)
            .some(
              (word, i, words) => word === match[1]!.toLowerCase() && words[i + 1] === match[2],
            ),
        ),
    ) ||
    !Number.isFinite(item.value) ||
    !/^nuprc-annual-report-20\d\d$/.test(source) ||
    (reportYear && !source.endsWith('-' + reportYear)) ||
    !item.cites.every(
      (c) =>
        c.source === source &&
        c.locator &&
        ctx.data.sources.some((s) => s.id === source && s.publisherId === 'nuprc'),
    )
  )
    return unavailable(
      'No annual report entry here supports that figure for the requested period and edition.',
      [m.id],
      periods,
    );
  const annualName = 'NUPRC’s ' + source.slice(-4) + ' annual report';
  const date = time.length === 4 ? time : formatPeriod(time);
  const days = periods.reduce((n, p) => n + daysInMonth(p), 0);
  const daily = units.some((s) => s.value.per === 'day');
  const targets = units.flatMap((s) => s.value.unit ?? []);
  const target = targets[0] ?? (daily && m.quantity === 'volume' ? perDay(m.unit) : m.unit);
  const unit = target === 'thousand barrels a day' ? 'kb/d' : target;
  const per = readUnit(unit)?.per;
  const converted = convert(item.value, m.unit, unit, days);
  if (
    targets.length > 1 ||
    converted === undefined ||
    units.some((s) => s.value.unsupported) ||
    (daily && !per) ||
    (!per && /\b(?:average|mean)\b/i.test(text) && !comparison) ||
    (/\bhow many\b/i.test(text) && !targets.length)
  )
    return unavailable(
      'The requested unit or averaging basis does not match the reported figure.',
      [m.id],
      periods,
    );
  const months = periods.length === 1 ? point(view, time) : overall(view, periods, ctx);
  const complete = months.used.length === periods.length && months.value !== null;
  if (!complete && comparison)
    return unavailable('The monthly series is incomplete for this comparison.', [m.id], periods);
  const showUnit = unit === 'barrels a day' && /\bb(?:\/d|pd)\b/i.test(text) ? 'b/d' : unit;
  // Changing scale alone preserves the published precision. Converting
  // between a rate and a volume introduces a new rounding decision.
  const scale = Math.log10(convert(1, m.unit, unit) ?? 0);
  const precision = (value: number, original: number) =>
    Number.isInteger(scale) ? Math.max(0, original - scale) : digitsFor(value);
  const printedDigits =
    m.quantity === 'share' ? 2 : Math.min(3, String(item.value).split('.')[1]?.length ?? 0);
  const digits = precision(converted, printedDigits);
  const label = annualName + ' · ' + m.name + ' for ' + date;
  const derived =
    m.formula?.kind === 'share'
      ? 'The share uses the annual report figures for the part and the whole.'
      : m.formula?.kind === 'difference' && time.length === 4
        ? 'Condensate is calculated as combined output less crude oil.'
        : '';
  const conversion =
    unit !== m.unit
      ? 'The report basis is ' +
        figure(item.value, m.unit, printedDigits) +
        (readUnit(m.unit)?.per !== per ? ' over ' + days + ' days.' : '.')
      : '';
  const value = { label, value: converted, unit: showUnit, digits };
  const blocks: Block[] = [
    derived || conversion
      ? { type: 'calc', ...value, text: [derived, conversion].filter(Boolean).join(' ') }
      : { type: 'stat', ...value },
  ];
  const subject = m.name + ' for ' + date;
  let title =
    subject +
    (m.name.endsWith('sales') ? ' were ' : ' was ') +
    figure(converted, showUnit, digits) +
    ' according to ' +
    annualName;
  if (!onlyReport && complete && months.value !== null) {
    const result = convert(months.value, m.unit, unit, days)!;
    const name =
      periods.length === 1
        ? 'Monthly table'
        : m.quantity === 'rate'
          ? 'Day-weighted monthly average'
          : m.quantity === 'share'
            ? 'Share from monthly totals'
            : 'Sum of monthly figures';
    const monthlyDigits = precision(result, Math.max(m.digits, printedDigits));
    const shown = figure(result, showUnit, monthlyDigits);
    if (comparison) {
      title =
        subject +
        ' · ' +
        figure(converted, showUnit, digits) +
        ' in ' +
        annualName +
        ' and ' +
        shown +
        ' from the monthly series';
      const gap = withoutNoise(result - converted);
      const percent =
        converted && m.unit !== '%'
          ? ' (' + figure(Math.abs(gap / converted) * 100, '%', 1) + ' of the annual report figure)'
          : '';
      const deltaUnit = m.unit === '%' ? 'percentage points' : showUnit;
      const gapText =
        gap === 0
          ? 'The two figures agree.'
          : 'The monthly figure is ' +
            figure(Math.abs(gap), deltaUnit, Math.max(digits, m.digits)) +
            (gap > 0 ? ' higher' : ' lower') +
            percent +
            '.';
      blocks.push({
        type: 'calc',
        label: name,
        text: shown + '. ' + gapText,
        value: result,
        unit: showUnit,
        digits: monthlyDigits,
      });
      if (/\b(?:difference|gap|less|higher|lower)\b/i.test(text)) {
        const value = withoutNoise(converted - result);
        blocks.push({
          type: 'calc',
          label: 'Annual report less monthly series',
          text:
            figure(converted, showUnit, digits) +
            ' minus ' +
            shown +
            ' gives ' +
            figure(value, deltaUnit, monthlyDigits) +
            '.',
          value,
          unit: deltaUnit,
          digits: monthlyDigits,
        });
      }
    } else
      blocks.push(
        prose('Monthly series for comparison', name + ' · ' + shown + ' for ' + date + '.'),
      );
  }
  const table = ctx.data.tables.find(
    (t) =>
      m.unit === 'kb/d' &&
      t.id === 'oil-' + time.slice(0, 4) + '-reconciled' &&
      t.source === source,
  );
  // A yearly entry has no individual monthly points. Only the comparison
  // contributes monthly observations, statuses and notes to the response.
  const annual = { ...collect(view, []), value: item.value };
  const results = complete && !onlyReport ? [annual, months] : [annual];
  const response = respond(
    {
      kind: 'answer',
      title,
      reading: 'National ' + m.name.toLowerCase() + ' for ' + date + ' from ' + annualName + '.',
      query: {
        intent: 'reconciliation',
        operation: comparison ? 'compare' : 'point',
        measures: [m.id],
        periods,
        entities: [],
      },
      blocks,
      results,
      cites: results.length > 1 ? [...item.cites, ...releaseCites(view, periods, ctx)] : item.cites,
      links: table ? [{ label: table.shortTitle, to: 'catalogue/' + table.id }] : [],
    },
    noReading,
    ctx,
  );
  // The source of the named entry goes first. Coverage describes the
  // monthly comparison only, not the status of an annual report.
  response.citations.sort((a, b) => Number(b.id === source) - Number(a.id === source));
  if (response.coverage) {
    if (results.length > 1) response.coverage.text = 'Monthly series · ' + response.coverage.text;
    else delete response.coverage; // No monthly observations went into this figure.
  }
  return response;
}
