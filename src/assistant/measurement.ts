// Resolve one measurement request. Keep the measure, calendar, units and
// operation separate. Only the regular evidence engine may supply the result.
import type { AskResponse, Context, Operation } from './contract.ts';
import type { BoundMeasure } from './reported.ts';
import { periodRange } from '../shared/periods.ts';
import { prose } from './respond/blocks.ts';

interface Grammar {
  bind: (q: string) => BoundMeasure | undefined;
  dates: (q: string) => { text: string; periods: string[]; span: boolean } | undefined;
  audit: (
    id: string,
    label: string,
  ) => { conflict: boolean; times: readonly (readonly [string, string])[] | undefined };
}

const units: readonly [RegExp, string][] = [
  [/\b(?:mmscf|million standard cubic feet)(?:\/d|d| (?:per|a|each) day)\b/, 'MMSCF/d'],
  [/\b(?:bscf|billion standard cubic feet)(?:\/d|d| (?:per|a|each) day)\b/, 'Bscf/d'],
  [/\b(?:mmscf|million standard cubic feet)\b/, 'MMSCF'],
  [/\b(?:kb\/d|thousand barrels (?:a|per) day)\b/, 'kb/d'],
  [/\b(?:barrels (?:a|per) day|b\/d|bpd)\b/, 'barrels a day'],
  [/\b(?:us )?dollars (?:a|per) barrel\b/, 'US$/barrel'],
  [/\bthousand tonnes (?:daily|a day|per day)\b/, 'thousand tonnes a day'],
  [/\bmillion litres (?:daily|a day|per day)\b/, 'million litres a day'],
  [/\bdays\b/, 'days'],
];
const lead =
  /^(?:(?:please|kindly) )?(?:(?:could|can|would) (?:you |i (?:have|get|see) ))?(?:(?:show|give|tell|send|find|fetch|pull)(?: me)? |i (?:need|want) |(?:by )?how (?:much|many) |what (?:were|is|was|did|are) )?/;
const subject =
  /^(?:the |a )?(?:reported |measured |published |national |monthly )?(?:(?:amount|figure|quantity|volume|rate|level|value|number|reading) (?:for|of) )?(?:the )?metric(?: (?:figure|rate|number|reading|volume|quantity|level|value))?$/;
const timeWord = /\b(?:(?:in|for|during|over|of) (?:the )?)?period\b/;
export function measurement(
  q: string,
  ctx: Context,
  ask: (s: string) => AskResponse,
  grammar: Grammar,
) {
  if (
    /\b(?:annual|reconciled|revised|revision|versus the|obligation|by state|instead|before|after|since|until|projected|forecast)\b/.test(
      q,
    )
  )
    return;
  const latest = /\b(?:latest|newest|most recent|last available|last reported|last published)\b/;
  const newest = latest.test(q);
  const ratio =
    /^what (?:percentage|share|percent|fraction) of (?:all )?(?:the )?(?:rigs|rigs listed|listed rigs) (?:in|for) ([a-z]+ \d{4}) (?:were|are) (active|on standby|stacked|moving)$/.exec(
      q,
    );
  if (ratio) {
    const period = grammar.dates(q)?.periods[0];
    const id = ratio[2] === 'on standby' ? 'standby' : ratio[2];
    const a = ask('What share of total rigs were ' + ratio[2] + ' in ' + ratio[1] + '?');
    if (
      a.kind === 'answer' &&
      a.query.operation === 'share' &&
      a.citations.length &&
      a.query.measures.join() === 'rigs-' + id + ',rigs-total' &&
      a.query.periods.join() === period
    )
      return a;
    return;
  }
  const when = grammar.dates(
    q.replace(/\bh([12]) (?=\d{4}\b)/, (_, n) => (n === '1' ? 'first half ' : 'second half ')),
  );
  if ((!when && !newest) || (when && newest)) return;
  const phrase = (when?.text ?? q)
    .replace(
      /\b(?:commercial|commercial sector) gas (?:supply|deliveries|delivery)\b/,
      'gas to commercial users',
    )
    .replace(/\b(?:power|power sector) gas (?:supply|deliveries|delivery)\b/, 'gas to power plants')

    .replace(
      /\b(?:ago|diesel) (?:supplied locally|from domestic sources)\b/,
      'domestic diesel supply',
    )
    .replace(
      /\b(?:pms|petrol) (?:supplied locally|from domestic sources)\b/,
      'domestic petrol supply',
    )
    .replace(
      /\bhow many days (?:of )?(.+?) (?:stock cover|cover|stocks?) (?:did (?:we|nigeria) have|were there)\b/,
      '$1 stock cover',
    )
    .replace(/\bhow many days would (.+?) stocks? (?:have )?last(?:ed)?\b/, '$1 stock cover')
    .replace(
      /\bhow much (?:stock )?cover did (?:we|nigeria) have for (.+?) (?=(?:in|for|during) period)/,
      '$1 stock cover ',
    )
    .replace(/\b(?:cooking gas|lpg) (?:stock cover|cover)\b/, 'lpg stock cover')
    .replace(/\b(?:jet fuel|atk) stock cover\b/, 'aviation fuel stock cover')
    .replace(/\b(?:total gas produced|total gas production|total natural gas output)\b/, (match) =>
      /\b(?:month for|month of)\b/.test(q) ? 'gross gas production' : match,
    )
    .replace(/\bwhat (?:was|is) the (?:monthly )?loss in (?=mmscf\b)/, (match) =>
      /\bgas shrinkage\b/.test(q) ? 'in ' : match,
    )
    .replace(/\b(?:standby rig count|number of standby rigs)\b/, 'rigs on standby')
    .replace(/\b(?:what was |what is )?(?:a |the )?barrel worth in (?:us )?dollars\b/, (match) =>
      /\bbonny light\b/.test(q) ? 'in us dollars per barrel' : match,
    )
    .replace(/\bbonny light (?=period in us dollars per barrel)/, 'bonny light crude oil price ')
    .replace(
      /\b(?:did (?:we|nigeria) import any|was any) (lpg|petrol|diesel|cooking gas) (?:imported )?(?=in period)/,
      '$1 imports ',
    )
    .replace(/\bwhat rate does (?:the )?(?:record|data|table) show$/, ' rate')
    .replace(/\b(?:each|every) month of period\b/, 'in period')
    .replace(
      /\b(?:give|show|express|use) (?:the (?:figure|result|answer) in )?(?=mmscf|bscf\/d|kb\/d)/,
      'in ',
    )
    .replace(
      /\b(?:what (?:was|is) )?the daily figure in million litres\b/,
      'in million litres per day',
    )
    .replace(/\b(?:the )?(?:weakest|lowest|worst) month (?:for|of) /, 'lowest month for ')
    .replace(/\b(?:the )?(?:strongest|highest|best) month (?:for|of) /, 'highest month for ')

    .replace(/\belectricity sector gas deliveries\b/, 'gas to power plants')
    .replace(
      /\b(?:natural )?gas (?:did (?:we|nigeria) put to use|was put to use)\b/,
      'gas utilised',
    )
    .replace(
      /\b(?:associated gas) (?:came up|produced|extracted) with (?:the )?oil\b/,
      'associated gas',
    )
    .replace(/\b(?:bonny light price|price of bonny light crude)\b/, 'bonny light crude oil price')
    .replace(
      /\b(?:stock cover|days of stock) (?:for|of) (petrol|diesel|lpg|aviation fuel)\b/,
      '$1 stock cover',
    )
    .replace(/\b(?:crude only|crude oil only) rate\b/, 'crude oil production')
    .replace(/\bgross (?:natural )?gas (?:volume|output)\b/, 'gross gas production');
  const b = grammar.bind(
    phrase.replace(/\b(?:gas )?shrinkage(?: volume)? in (?:the )?gas balance\b/, 'gas shrinkage'),
  );
  if (
    b?.ids.length !== 1 ||
    !b.labels[0] ||
    /^(?:including|excluding|without|oil$|gas$)/.test(b.labels[0])
  )
    return;
  const view = ctx.measures.get(b.ids[0]!);
  if (!view) return;
  const m = view.measure;
  // The value of output may mean its proceeds. Physical units cannot
  // stand in for a price or a cash amount.
  if (/\bvalue\b/.test(b.text) && m.quantity !== 'price') return;
  const audit = grammar.audit(m.id, b.labels[0]);
  if (audit.conflict) return;
  const publisher = /\b(?:nuprc|cbn|nmdpra)\b/.exec(b.text)?.[0];
  if (publisher && !m.sources.some((s) => s.startsWith(publisher + '-'))) return;
  let text = b.text;
  if (publisher)
    text = text.replace(
      new RegExp('\\b(?:(?:from|per|according to) (?:the )?)?' + publisher + '\\b'),
      ' ',
    );
  if (newest)
    text = text
      .replace(latest, ' ')
      .replace(/\bmonth and (?=(?:mmscf|bscf\/d|kb\/d)$)/, '')
      .replace(
        /\b(?:and (?:its|the) (?:reporting )?month|and (?:its|the) date|and how firm is (?:this|that|the) (?:figure|number)|and (?:its|the) (?:data )?status|along with (?:its|the) month)$/,
        '',
      )
      .replace(/\b(?:usable|available|published|reported)\b/, ' ');
  const yearToDate = /\b(?:year to date|ytd) (?:through|to|up to) period\b/.test(text);
  const dates = when?.periods ?? (view.latest ? [view.latest] : []);
  const from = dates[0],
    to = dates.at(-1);
  if (!from || !to || to > ctx.now.slice(0, 7)) return;
  if (yearToDate && (!when || when.span || dates.length !== 1)) return;
  if (/\bleap year\b/.test(text)) {
    const y = Number(from.slice(0, 4));
    if (y % 4 !== 0 || (y % 100 === 0 && y % 400 !== 0)) return;
    text = text.replace('leap year ', '');
  }
  if (/\b(?:bottom out|hit a low|peak|hit a high)\b/.test(text)) {
    const peak = /\b(?:peak|hit a high)\b/.test(text);
    if (/\bdaily rate\b/.test(text) && m.quantity !== 'rate') return;
    text = text.replace(
      /^when did (?:the )?metric (?:bottom out|hit a low|peak|hit a high) (?:in|during|for) period(?: and at what (?:daily rate|level|value))?$/,
      (peak ? 'highest' : 'lowest') + ' month for metric in period',
    );
  }
  const output = /\b(?:csv|spreadsheet|chart|plot|graph)\b/.test(text);
  const compare =
    /\b(?:move|moved|change|changed|difference|compare|versus|vs|higher|lower|increase|decrease)\b/.test(
      text,
    );
  if (output && compare) return;
  let periods = yearToDate ? periodRange(from.slice(0, 4) + '-01', to) : dates;
  if (dates.length === 2 && !when?.span && !compare) {
    if (!/\b(?:from )?period (?:through|to) period\b/.test(text)) return;
    periods = periodRange(from, to);
  }
  if (periods.length > 120) return;
  // Check against the ordinary reader independently, including open ranges.
  if (!newest && !yearToDate) {
    const named = new Set(audit.times?.flatMap(([x, y]) => (compare ? [x, y] : periodRange(x, y))));
    if (named.size !== periods.length || periods.some((p) => !named.has(p))) return;
  } else if (newest && audit.times?.length) return;
  const single = periods.length === 1;
  if (compare && (when?.span || dates.length !== 2)) return;
  const dateFrame = compare
    ? /\b(?:between period and|from period to|period (?:vs|versus|and)) period\b/
    : yearToDate
      ? /\b(?:year to date|ytd) (?:through|to|up to) period\b/
      : dates.length === 2 && !when?.span
        ? /\b(?:from )?period (?:through|to) period\b/
        : timeWord;
  if (!newest && !dateFrame.test(text)) return;
  if (!newest) text = text.replace(dateFrame, ' ');
  text = text
    .replace(/^using actual days /, '')
    .replace(/\bin the monthly table\b/, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const unit = units.find(([re]) => re.test(text));
  if (unit)
    text = text
      .replace(unit[0], ' unit ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b(?:(?:measured |expressed |reported )?(?:in|as) )?unit\b(?: of\b)?/, ' ');
  const daily = /\b(?:daily|per day|a day|each day|daily pace)\b/.test(text);
  const u = unit?.[1] ?? (daily && m.unit === 'MMSCF' ? 'Bscf/d' : m.unit);
  if (
    (daily && u === 'MMSCF') ||
    (u !== m.unit &&
      !(m.unit === 'MMSCF' && ['Bscf/d', 'MMSCF/d'].includes(u)) &&
      !(m.unit === 'kb/d' && u === 'barrels a day'))
  )
    return;
  if (
    daily &&
    ![
      'Bscf/d',
      'MMSCF/d',
      'kb/d',
      'barrels a day',
      'million litres a day',
      'thousand tonnes a day',
    ].includes(u)
  )
    return;
  if (/\bvolume\b/.test(text) && m.quantity !== 'volume') return;
  if (/\brate\b/.test(text) && !u.endsWith('/d') && m.quantity !== 'rate') return;
  text = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(lead, '')
    .replace(/^our (?=(?:lowest|highest) month)/, '')
    .replace(/^(?:was|were|is|did) /, '')
    .replace(
      /^(?:a |the )?(?:monthly )?(?:daily pace of|average daily|daily average of|daily) /,
      '',
    )
    .replace(/ (?:a day|per day|each day|daily|please)$/, '')
    .trim();
  let op: Operation = 'point',
    command = 'What was';
  const converted = m.unit !== u;
  if (output) {
    text = text.replace(
      /^(?:export|download|send|generate|create|draw|make)(?: me)? (?:as )?(?=(?:a |an )?(?:csv|chart|graph|spreadsheet|plot)\b)/,
      '',
    );
    if (converted || single || !/^(?:a |an )?(?:csv|spreadsheet|plot|graph|chart)\b/.test(text))
      return;
    op = 'trend';
    command = /\b(?:csv|spreadsheet)\b/.test(text) ? 'Export as CSV' : 'Chart';
    text = text.replace(
      /^(?:a |an )?(?:csv|spreadsheet|plot|graph|chart) (?:of |for |showing )?/,
      '',
    );
  } else if (compare) {
    op = 'compare';
    command = 'Compare';
    text = text
      .replace(/^(?:(?:the |percentage |percent )?(?:change|difference) (?:in|for)|compare) /, '')
      .replace(/ (?:move|change|increase|decrease|higher|lower)$/, '');
  } else if (!single) {
    if (/\b(?:largest|smallest|highest|lowest|maximum|minimum)\b/.test(text)) {
      op = /\b(?:largest|highest|maximum)\b/.test(text) ? 'max' : 'min';
      command = op === 'max' ? 'Highest month for' : 'Lowest month for';
      text = text
        .replace(
          /^(?:which month (?:had|saw) )?(?:the )?(?:largest|smallest|highest|lowest|maximum|minimum) (?:month for )?/,
          '',
        )
        .replace(/ and how many$/, '');
    } else if (/\b(?:total|sum)\b/.test(text) || yearToDate) {
      if (m.quantity !== 'volume' || converted) return;
      op = 'sum';
      command = 'Total';
      text = text.replace(/^(?:the )?(?:total|sum)(?: of)? /, '');
    } else if (/\baverage\b/.test(text) || daily || converted) {
      op = 'mean';
      text = text.replace(/^(?:the )?average (?:of )?/, '');
      command = 'Average';
    } else return;
  }
  if (!subject.test(text)) return;
  const span = single
    ? 'in ' + from
    : compare
      ? 'in ' + from + ' and ' + to
      : 'from ' + periods[0] + ' to ' + to;
  const result = ask(command + ' ' + m.name + ' ' + span + (converted ? ' in ' + u : '') + '?');
  const query = result.query;
  if (
    query.intent !== 'series' ||
    query.operation !== op ||
    query.measures.join() !== m.id ||
    query.periods.join() !== periods.join() ||
    !result.citations.some(
      (c) => m.sources.includes(c.id) && (!publisher || c.id.startsWith(publisher + '-')),
    )
  )
    return;
  if (result.kind === 'not_covered' && single) {
    const row = m.months.find((r) => r.period === from);
    if (row?.value === null && row.note)
      return {
        ...result,
        blocks: [
          prose(
            'Missing observation',
            row.note + ' Missing observations cannot be counted as zero.',
          ),
          ...result.blocks,
        ],
      };
    return result;
  }
  if (result.kind !== 'answer') return;
  if (output) {
    const filter = '?s=' + encodeURIComponent(m.id) + '&from=' + from + '&to=' + to;
    if (
      !['/api/series.csv', '/explore'].every((path) =>
        result.links.some((l) => l.href === path + filter),
      )
    )
      return;
  } else if (!result.blocks.some((b) => (b.type === 'stat' || b.type === 'calc') && b.unit === u))
    return;
  if (single && newest) {
    const row = m.months.find((r) => r.period === from);
    if (!row || row.value === null) return;
    return {
      ...result,
      blocks: [
        ...result.blocks,
        prose(
          'Reporting status',
          from + ' · ' + row.status + (row.revisionNote ? ' · ' + row.revisionNote : ''),
        ),
      ],
    };
  }
  return result;
}
