// A figure in a named report is a separate observation. In particular, a
// complete run of monthly observations is never evidence of that figure.
import { convert, digitsFor, perDay, readUnit } from '../shared/conversion.ts';
import { withoutNoise, type AnnualFigure } from '../shared/measures.ts';
import { daysInMonth, formatPeriod } from '../shared/periods.ts';
import type { AskResponse, Block, Context, SeriesView } from './contract.ts';
import { collect, overall, point } from './engine/index.ts';
import { monthsOf, rowsOf } from './intents/reconciliation/reply.ts';
import { readAndTag } from './pipeline.ts';
import { noQuery, noReading, prose } from './respond/blocks.ts';
import { respond } from './respond/index.ts';
import { figure } from './respond/words.ts';
import { spansOf, tokensOf } from './taggers/span.ts';

const publicationName = /\b(?:annual reports?|reconciled)\b/i;
const monthly = /\b(?:monthly|months|bulletins?)\b/i;
const compare =
  /\b(?:compar\w+|versus|vs|against|differ\w*|discrepancy|gap|match\w*|agree\w*|higher|lower|more|less|same|both)\b/i;

// Apart from the measure, date and unit, only words about the two publications
// may be consumed. A second subject, place, amount or unrecognised owner stops it.
const framing = new Set(
  (
    'the a an in on for about according to from of as at per and or by its this it that with ' +
    'what which is are did do does was were how much many can could you i we me please ' +
    'give given gives gave show shows shown say says said list lists listed record records recorded ' +
    'report reports reported publish published put puts quote quotes find tell need want using based ' +
    'nuprc nigeria nigerian national official annual yearly reconciled year total totals sum combined average mean ' +
    'volume amount quantity figures figure numbers number rate alone only data table tables file files ' +
    'monthly bulletin bulletins series twelve months add up adds added together across all ' +
    'compare compares compared comparison versus vs against differ differs difference differences ' +
    'between match matches same gap agree agrees discrepancy higher lower more less than both percentage percent'
  ).split(' '),
);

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
  if (
    !publicationName.test(question) ||
    base.kind === 'denied' ||
    base.query.intent === 'restricted' ||
    base.kind === 'clarify' ||
    base.kind === 'help' ||
    base.query.topic
  )
    return;
  // Keep the existing guide, calendar, definition and claim readers.
  if (
    !/\b(?:gas|flar\w*|oil|crude|condensate|shrinkage|ag|nag)\b/i.test(question) ||
    /\b(?:deadline|due|meaning|define|why|which months|what is reconciliation|for (?:my|our|an) annual report)\b/i.test(
      question,
    )
  )
    return;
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
    base.kind === 'answer' &&
    (base.query.intent === 'series' || base.query.intent === 'reconciliation')
      ? unavailable('I could not verify this measure, period and scope in the requested report.')
      : undefined;
  if (/\b(?:cbn|nmdpra|nnpc|opec|jodi|world bank|central bank|satellite|nbs)\b/i.test(question))
    return unsupported();
  // The year on the cover and the year in the table need not be the same.
  const edition =
    /\b(?:(20\d\d) (?:nuprc[’']?s? )?annual report|annual report (?:for )?(20\d\d))\b/i.exec(
      question,
    );
  const reportYear = edition?.[1] ?? edition?.[2];
  const years = question.match(/\b20\d\d\b/g) ?? [];
  if (!years.length || years.length > 2 || (years.length === 2 && !edition)) return unsupported();
  const excludeMonthly =
    /\b(?:not|rather than|instead of) (?:the )?(?:sum of (?:the )?)?monthly (?:series|figures|reports?|bulletins?|files?|table|totals?|sum)[.?!]?$/i;
  const onlyReport =
    excludeMonthly.test(question) ||
    /\b(?:annual report only|only (?:from |in |the )*(?:nuprc[’']s )?(?:20\d\d )?annual report)\b/i.test(
      question,
    );
  const text = (
    years.length === 2 && edition ? question.replace(edition[0], 'annual report') : question
  )
    .replace(excludeMonthly, '')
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
    !view.measure.annual ||
    rest.length ||
    measures.some((s) => s.value.partial) ||
    spansOf(q, 'place').length ||
    spansOf(q, 'topic').length
  )
    return unsupported();
  const m = view.measure;
  const dates = spansOf(q, 'period');
  const period = dates[0]?.value;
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
  const periods = monthsOf(time);
  const units = spansOf(q, 'unit');
  const consumed = new Set(tokensOf([...dates, ...measures, ...units]));
  const comparison = monthly.test(text) || compare.test(text);
  if (
    (comparison && onlyReport) ||
    /\b(?:by state|states|company|operator|day by day|confidential|private|unreleased|unpublished)\b/i.test(
      text,
    ) ||
    q.tokens.some(
      (t) =>
        (t.possessive && !/^(?:nuprc|nigeria)$/.test(t.text)) ||
        (!consumed.has(t.index) && !framing.has(t.surface.toLowerCase().replace(/[’']s$/, ''))),
    ) ||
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
      cites: item.cites,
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
