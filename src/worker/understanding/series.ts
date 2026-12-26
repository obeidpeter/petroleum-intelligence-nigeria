import { lastReport } from '../../assistant/reported.ts';
import type { AskResponse, Context, Operation } from '../../assistant/contract.ts';
import { prose } from '../../assistant/respond/blocks.ts';
import { fromTo, isOrAre, measureInText } from '../../assistant/respond/words.ts';
import { formatPeriod, periodRange } from '../../shared/periods.ts';
import { idiom, propose, type Found, type Idiom } from './plan.ts';
import { gasFlow } from './gas.ts';
import { reportReading } from './reports.ts';
import { dates, index } from './slots.ts';
import type { Task } from './model.ts';
import type { LeftOver } from './usage.ts';

const commands: Partial<Record<Task, [RegExp, string, Operation?]>> = {
  point: [/\bmetric\b/, 'What was', 'point'],
  zero: [/\b(zero|nil|no|any|missing|figure)\b/, 'What was', 'point'],
  change: [
    /\b(change|difference|compare|movement|gap|rose|rise|fall|higher|more|happened|lower|versus|vs|move|vary|drop|increase|decrease|grew|fell|shift|slide|grow|swing|jump|decline|up or down|stack up)\b/,
    'Compare',
    'compare',
  ],
  percent: [/\b(percent|percentage|relative)\b/, 'Compare', 'compare'],
  high: [/\b(highest|maximum|biggest|most|peak|peaked|high|largest)\b/, 'Highest month for', 'max'],
  low: [/\b(lowest|minimum|least|low|smallest|bottom|weakest)\b/, 'Lowest month for', 'min'],
  mean: [/\b(mean|average)\b/, 'Average', 'mean'],
  sum: [/\b(sum|add|total|combined|entire|whole)\b/, 'Total', 'sum'],
  chart: [/\b(graph|plot|visualise|visualize|chart)\b/, 'Chart'],
  file: [/\b(export|csv|spreadsheet|download)\b/, 'Export as CSV'],
  brief: [/\b(brief|briefing|summary|summari[sz]e)\b/, 'Give me a short briefing on'],
};

/**
 * Each request as a question in the words of the site, for a plan that may only be offered. `name`
 * is the figure as a sentence names it, and `when` its months: "in March 2025", "from March to
 * November 2026", or "in March 2025 and June 2025" for a comparison. The exact path is asked each of
 * them before it is offered, and a test asks them for every figure.
 */
type Wording = (name: string, when: string) => string;
const figure: Wording = (name, when) =>
  `What ${isOrAre(name) === 'are' ? 'were' : 'was'} ${name} ${when}?`;
const comparison: Wording = (name, when) => `How did ${name} compare ${when}?`;
export const questions: Partial<Record<Task, Wording>> = {
  point: figure,
  // Whether there was any is a question for the figure.
  zero: figure,
  change: comparison,
  // Every comparison says the change in percent as well, where there is one.
  percent: comparison,
  high: (name, when) => `What was the highest month for ${name} ${when}?`,
  low: (name, when) => `What was the lowest month for ${name} ${when}?`,
  mean: (name, when) => `What was the average ${name} ${when}?`,
  sum: (name, when) => `What was the total ${name} ${when}?`,
  chart: (name, when) => `Can you show a chart of ${name} ${when}?`,
  file: (name, when) => `Can I download ${name} ${when} as a CSV file?`,
  brief: (name, when) => `Can I have a short briefing on ${name} ${when}?`,
};

// Phrases with different meanings in isolation. "Where did exports end up" asks for
// a destination. "Where did the figure for exports end up" asks for the published number.
const readings: readonly Idiom[] = [
  [
    /(?:what|which) daily (?:figure|rate) (?:is|was) (?:reported|recorded|listed|published) for metric (?:in|for|during) period/,
    'point',
    'what did we record for metric in period',
  ],
  [
    /between period and period how (?:much )?did (?:the )?metric (?:move|shift|change|vary)/,
    'change',
    'how much did metric change from period to period',
  ],
  [
    /(?:what|which) (?:figure|number|value) (?:was|is) (?:reported|published|recorded|listed|shown) for metric (?:in|for|during) period/,
    'point',
    'what did we record for metric in period',
  ],
  [
    /(?:what (?:was|is) (?:the )?(?:change|difference) in metric|how (?:did|has) metric (?:move|change)|how much did metric (?:move|change)) (?:between period and|from period to) period/,
    'change',
    'how much did metric change from period to period',
  ],
  [
    /(?:what (?:was|is) (?:the )?(?:percentage|percent) change in metric|how did metric change in (?:percentage|percent) terms) (?:between period and|from period to) period/,
    'percent',
    'percentage change in metric between period and period',
  ],
  [
    /(?:what|which) month (?:in|of|during) period (?:saw|had|recorded) (?:the )?(?:highest|largest|biggest) (?:amount of |volume of |figure for )?metric/,
    'high',
    'when was metric highest in period',
  ],
  [
    /(?:what|which) month (?:in|of|during) period (?:saw|had|recorded) (?:the )?(?:lowest|smallest) (?:amount of |volume of |figure for )?metric/,
    'low',
    'when was metric lowest in period',
  ],
  [
    /where did (?:the )?(?:figure|number|value) for metric (?:end up|land|finish) (?:in|for) period/,
    'point',
    'what did we record for metric in period',
  ],
  [
    /(?:how (?:much|many) (?:metric|metric were reported)|what (?:was|were) (?:the )?(?:figure for )?metric) (?:in|for|during) period according to (?:the )?public (?:records|data|report)/,
    'point',
    'what did we record for metric in period',
  ],
  [
    /(?:what (?:was|is) (?:the )?(?:daily rate|daily figure|average daily rate) (?:of|for) metric (?:in|for|during) period|how much metric (?:in|for|during) period (?:on an average day|per day|a day))/,
    'point',
    'what did we record for metric in period',
  ],
  [
    /(?:can|should) (?:i |we )?(?:take|read|treat|count) (?:the )?(?:figure for )?metric (?:in|for) period as (?:zero|nil)/,
    'zero',
    'was metric really zero in period',
  ],
  [
    /(?:can|should) (?:zero|nil) be (?:taken|used|read) as (?:the )?(?:metric figure|figure for metric) (?:in|for) period/,
    'zero',
    'was metric really zero in period',
  ],
  [
    /(?:was|is) (?:the )?period metric (?:actually |really |reported as )?(?:zero|nil)/,
    'zero',
    'was metric really zero in period',
  ],
  [
    /(?:draw|show|plot|make|give)(?: me)? (?:a )?(?:line )?(?:chart|graph) (?:of|for|showing) (?:the )?metric (?:covering|from) period (?:to|through) period/,
    'chart',
    'plot metric from period to period',
  ],
  [
    /(?:give|send|write|prepare|draft)(?: me)? (?:a )?(?:brief |short )?(?:summary|briefing|brief) (?:of how|on how) metric (?:moved|changed) from period (?:through|to) period/,
    'brief',
    'summarise how metric moved from period to period',
  ],
  [
    /(?:i (?:would like|need|want) |give me |send me )?(?:an? )?(?:export|download|spreadsheet|csv)(?: file)? (?:of|for|with) metric from period (?:through|to) period(?: (?:as|in) (?:a )?(?:spreadsheet|csv)(?: file)?)?/,
    'file',
    'give me a spreadsheet of metric from period to period',
  ],
];

const units = [
  [
    /\b(?:in )?thousand tonnes (?:a|per|each) day\b/,
    'thousand tonnes per day',
    /^thousand tonnes a day$/,
    /\bthousand tonnes (a|per) day\b/i,
  ],
  [
    /\b(?:in )?tonnes (?:a|per|each) day\b/,
    'tonnes per day',
    /^thousand tonnes a day$/,
    /\d tonnes (a|per) day\b/i,
  ],
  [
    /\b(?:barrels (?:per|a|each) day|bpd|b\/d)\b/,
    'barrels per day',
    /^(k|m)b\/d$/,
    /\bbarrels (a|per) day\b/i,
  ],
  [
    /\b(?:in )?(?:mmscf|million standard cubic feet)(?: (?:a|per|each) day|\/d|d)\b/,
    'MMSCF per day',
    /^(?:MMSCF|Bscf\/d)$/,
    /\bMMSCF\/d\b/i,
  ],
  [
    /\b(?:in )?(?:bscf|billion standard cubic feet)(?: (?:a|per|each) day|\/d|d)\b/,
    'Bscf per day',
    /^(?:MMSCF|Bscf\/d)$/,
    /\bBscf\/d\b/i,
  ],
  [
    /\b(?:million )?litres (?:a|per) day\b/,
    'million litres a day',
    /^million litres a day$/,
    /\bmillion litres (a|per) day\b/i,
  ],
  [/\b(?:in )?days\b/, '', /^days$/, /\bdays?\b/i],
  [/\b(?:in )?kb\/d\b/, '', /^kb\/d$/, /\bkb\/d\b/i],
  [/\b(?:in )?(?:mmscf|million standard cubic feet)\b/, 'MMSCF', /^MMSCF$/, /\bMMSCF\b(?!\/)/i],
  [/\b(?:in )?(?:bscf|billion standard cubic feet)\b/, 'Bscf', /^MMSCF$/, /\bBscf\b(?!\/)/i],
] as const;

export function bindMeasure(text: string, ctx: Context) {
  const original = index(ctx).metric.match(text, 'metric');
  const flow = gasFlow(text);
  // Do not reduce a more specific measure (a share or a type of gas)
  // to a shorter substring such as "gas produced".
  const expanded =
    flow &&
    (!original ||
      (original.ids.length === 1 && flow.labels[0]!.length > original.labels[0]!.length));
  return { found: expanded ? flow : original, expanded };
}
export function latestReading(q: string, ctx: Context, ask: (s: string) => AskResponse) {
  const { found } = bindMeasure(q, ctx);
  if (found) return lastReport(q, found, ctx, ask);
}

export function domesticComparison(q: string, ctx: Context, ask: (s: string) => AskResponse) {
  const t = dates(q);
  if (!t || t.span || t.periods.length !== 1 || t.periods[0]! > ctx.now.slice(0, 7)) return;
  const clause = t.text.replace(/^(?:during|for|in) period (.+)$/, '$1 in period');
  if (
    !/^(?:did (?:we|nigeria|producers) sell more (?:natural )?gas (?:locally|domestically|in nigeria) or (?:for export|overseas|abroad)|was more (?:natural )?gas sold (?:locally|domestically) or (?:for export|abroad)|(?:which was (?:higher|larger)|compare) domestic gas sales (?:and|or|with|vs) (?:gas exports|gas export sales|export sales)) (?:in|for|during) period$/.test(
      clause,
    )
  )
    return;
  const a = ask('Compare domestic gas sales and gas export sales in ' + t.periods[0] + '?');
  if (
    a.kind === 'answer' &&
    a.query.operation === 'compare' &&
    a.query.periods.join() === t.periods[0] &&
    a.query.measures.join() === 'domestic,gas-exports' &&
    a.citations.length &&
    a.blocks.filter((b) => b.type === 'stat' && b.unit === 'MMSCF').length === 2
  )
    return a;
}
export function series(
  q: string,
  ctx: Context,
  ask: (s: string) => AskResponse,
  left: LeftOver,
): Found {
  const time = dates(
    q
      .replace(/\bper cent\b/g, 'percent')
      .replace(/\bon a typical day\b/g, 'on an average day')
      .replace(
        /^what did (.+) (?:receive|get) in ([a-z]+ \d{4}) in terms of (?:natural )?gas supply$/,
        'how much gas did $1 receive in $2',
      )
      .replace(/\b(?:the )?three months of (q[1-4] \d{4})$/, '$1')
      .replace(/\b(in|for|during|over) the (?=(?:first|second|last) (?:half|six months))/, '$1 ')
      .replace(/\b(in|for|during|over) the (?=(?:first|second|third|fourth) quarter\b)/, '$1 '),
  );
  if (!time) return;
  const { found, expanded } = bindMeasure(time.text, ctx);
  if (!found || found.ids.length !== 1) return;
  const m = ctx.measures.get(found.ids[0]!)?.measure;
  if (!m) return;
  // "How much was crude oil in March": the exact path reads this as a question about a price.
  if (left.asksPrice && m.id !== 'price-crude') return;
  // "When was crude oil highest": there the exact path reads the price as well, and for certain.
  if (left.readsAnother(m.id, found.labels.join(' '))) return;
  // A new predicate must not absorb an owner's name into the slot.
  const unused = left.figure(m.id);
  if (found.labels.some((label) => label.split(' ').some((w) => unused(w)?.owns))) return;
  let text = found.text.replace(
    /^metric in period came to how many standard cubic feet in millions$/,
    'how many million standard cubic feet metric in period',
  );

  const oneMonth = !time.span && time.periods.length === 1;
  if (
    /\b(?:vented|reinjec\w*|demand|proven|reserves|planned|contracted|allocated|consumed|ownership|hypothetical)\b/.test(
      text,
    )
  )
    return;
  const dailyGas =
    oneMonth &&
    m.unit === 'MMSCF' &&
    /\b(?:per day|a day|each day|daily|on an average day)\b/.test(text);
  // A source named by the user must publish this particular series.
  const publisher = /\b(nuprc|nmdpra|cbn)\b/.exec(text)?.[1];
  if (publisher && !m.sources[0]?.startsWith(publisher + '-')) return;
  // A publication question may identify an absent observation even when there is
  // no number to display. Never use it to supply a total for a rate.
  const availability =
    /^(?:is (?:an? |the )?period metric(?: volume| figure| number)? (?:already |yet |now )?available|do we have (?:an? |the )?metric(?: figure| number)? (?:in|for) period(?: yet)?)$/.test(
      text,
    );
  if (
    availability &&
    time.periods.length === 1 &&
    !time.span &&
    (!text.includes('volume') || m.quantity === 'volume') &&
    !m.months.some((row) => row.period === time.periods[0] && row.value !== null)
  ) {
    text = 'what did we record for metric in period';
  }
  if (m.quantity === 'share') text = text.replace(/ as (?:a )?(?:percentage|percent)$/, '');
  if (m.id === 'gas')
    text = text.replace(
      /^what metric (?:per day|a day|each day) in period/,
      'how much metric per day in period',
    );
  const requested = units.find(([pattern]) => pattern.test(text));
  if (dailyGas && requested && !requested[1].includes('per day')) return;
  // For a gas delivery rate the whole-month amount is a separate
  // calculation. Request it explicitly and check both outputs.
  const fullMonth = m.unit === 'Bscf/d' && /\btotal\b/.test(q);
  if (fullMonth) {
    if (!oneMonth || requested || !/\btotal (?:natural gas|metric)\b/.test(q + ' ' + text)) return;
    text = text.replace(/\btotal metric\b/, 'metric');
  }
  const unit =
    requested ?? (dailyGas ? units.find((rule) => rule[1] === 'Bscf per day') : undefined);
  if (requested) {
    if (!requested[2].test(m.unit)) return;
    text = text.replace(requested[0], ' ').replace(/\s+/g, ' ').trim();
    if (
      m.unit === 'days' &&
      /^how many would (?:the )?metric have lasted (?:in|for|during) period$/.test(text)
    )
      text = 'what did we record for metric in period';
  }
  // Bare "including" or "excluding" is only a production qualifier beside
  // an explicit daily barrel unit. Never let it supply a metric for trade or storage.
  if (
    /^(?:including|excluding|without) /.test(found.labels[0] ?? '') &&
    (!unit?.[1].startsWith('barrels') || !/\b(?:produce|produced)\b/.test(text))
  )
    return;
  // The exact reader can explain why a change has no supported causal
  // attribution. Only reuse a cited limitation for the same two months.
  if (
    /^why did (?:the )?metric (?:move|shift|vary|change) (?:from period to|between period and) period$/.test(
      text,
    ) &&
    !time.span &&
    time.periods.length === 2 &&
    !unit &&
    !publisher &&
    left.times &&
    [...new Set(left.times.flat())].join() === time.periods.join() &&
    time.periods[1]! <= ctx.now.slice(0, 7)
  ) {
    const r = ask(
      'Why did ' +
        m.name +
        ' change between ' +
        time.periods.map((p) => formatPeriod(p)).join(' and ') +
        '?',
    );
    if (
      r.kind === 'not_covered' &&
      r.query.topic === 'causes' &&
      r.query.measures.join() === m.id &&
      r.query.periods.join() === time.periods.join() &&
      r.citations.length
    )
      return r;
  }
  if (
    /\b(latest|current|today|why|before|after|yearly|next|annual|since|until|new|previous|or more|and then|every other)\b/.test(
      text,
    )
  )
    return;
  // An isolated year is not an invitation to invent a month or an aggregation.
  // A single, explicit month can lead or end the clause. Never move an endpoint
  // of a range or turn an open date into a single month.
  const sentence =
    !time.span && time.periods.length === 1
      ? text.replace(/^(?:in|for|during) period (.+)$/, '$1 in period')
      : text;
  if (
    oneMonth &&
    /^(?:what (?:was|is)|give me) (?:the )?published period (?:figure|value) for (?:national )?metric$/.test(
      text,
    )
  )
    text = 'what did we record for metric in period';
  if (unit && (m.id === 'gas-associated' || m.id === 'gas-nonassociated'))
    text = text.replace(
      /^how many did (?:we|nigeria) produce from metric in period$/,
      'how many metric in period',
    );
  const report = reportReading(text, m, oneMonth, unused, unit?.[1]);
  const proposal =
    report ??
    idiom(sentence, readings, unused) ??
    propose(
      text,
      'difference change compare decrease increase higher lower more than rise fall gap vary vs move moved movement grew fell shift drop biggest largest show put stood stand level amount available published produced produce reported record recorded report put rate count output number daily during listed single quoted readings read data cover out ended were showing see missing percentage percent terms relative zero nil any no',
      left.figure(m.id),
    );
  if (!proposal || (publisher && !report)) return;
  if (expanded && !report && !proposal.stands) return;
  const { task, stands } = proposal;
  if (/\b(trade|trading|fetch)\b/.test(text) && m.id !== 'price-crude') return;
  if (/\blast\b/.test(text) && m.unit !== 'days') return;
  if (/\b(day|daily|rate)\b/.test(text) && m.quantity !== 'rate' && !unit?.[1]) return;
  if (
    /\b(volume|volumes)\b/.test(text) &&
    m.quantity !== 'volume' &&
    !unit?.[1] &&
    !(report && oneMonth && m.unit === 'Bscf/d' && !/\btotal\b/.test(text))
  )
    return;
  if (/\b(count|tally)\b/.test(text) && m.quantity !== 'count') return;
  if (
    /\b(brief|briefing|summari[sz]e|summary)\b/.test(text) &&
    task !== 'brief' &&
    !(
      report &&
      task === 'point' &&
      /^for (?:a |the )?(?:monthly )?brief(?:ing)? i need /.test(text)
    )
  )
    return;
  if (/\b(chart|plot|graph)\b/.test(text) && task !== 'chart') return;
  if (/\b(csv|download|export|spreadsheet)\b/.test(text) && task !== 'file') return;
  const plan = commands[task];
  if (!plan || !plan[0].test(text)) return;
  const single = task === 'point' || task === 'zero',
    pair = task === 'change' || task === 'percent';
  if (single && (time.span || time.periods.length !== 1)) return;
  if (pair && (time.span || time.periods.length !== 2)) return;
  if (
    !pair &&
    /\b(change|increase|decrease|movement|percent|percentage|higher|lower|vs|more|than|compare|difference|vary|shift|fell|gap|rise|fall)\b/.test(
      text,
    )
  )
    return;
  if (!single && /\b(no|missing|nil|zero)\b/.test(text)) return;
  if (
    /\b(produce|produced|output)\b/.test(text) &&
    !['combined', 'crude', 'condensate', 'gas', 'gas-associated', 'gas-nonassociated'].includes(
      m.id,
    )
  )
    return;
  if (/\bcover\b/.test(text) && m.unit !== 'days') return;
  if (/^(?:sum|mean|high|low)$/.test(task) && time.periods.length < 2) return;
  if (task === 'sum' && m.quantity !== 'volume') return;
  if (
    !single &&
    !pair &&
    !time.span &&
    time.periods.length === 2 &&
    /\bperiod (?:and|versus|vs) period\b/.test(text) &&
    !text.includes('between')
  )
    return;
  const first = time.periods[0]!,
    last = time.periods.at(-1)!;
  const periods = pair ? time.periods : periodRange(first, last);
  // Both readers must find the same months. To the exact path, "from March 2025" runs to the
  // latest month, and here it would be March alone. And "in March and in June" is two months to
  // it, not the four from March to June. Only a comparison takes the two ends of a range.
  const named = new Set(
    left.times?.flatMap(([from, to]) => (pair ? [from, to] : periodRange(from, to))),
  );
  if (named.size !== new Set(periods).size || !periods.every((period) => named.has(period))) return;
  if (periods.length > 120 || periods.some((p) => p > ctx.now.slice(0, 7))) return;
  const span =
    single || first === last
      ? 'in ' + first
      : pair
        ? 'in ' + first + ' and ' + last
        : 'from ' + first + ' to ' + last;
  const inUnit = unit?.[1] ? ' in ' + unit[1] : '';
  // A plan whose words could not be confirmed is asked as the visitor would read it, and it has to
  // pass every check below like one that stands. Then the question is offered, and not its reply.
  const when =
    single || first === last
      ? 'in ' + formatPeriod(first)
      : pair
        ? 'in ' + formatPeriod(first) + ' and ' + formatPeriod(last)
        : 'from ' + fromTo(first, last);
  if (fullMonth && (!stands || task !== 'point')) return;
  const asked = stands
    ? [fullMonth ? 'What was the total' : plan[1], m.name, span + inUnit].join(' ') + '?'
    : questions[task]?.(measureInText(m), when + inUnit);
  if (!asked) return;
  const result = ask(asked);
  const { query } = result;
  // A chart lists only observations it used. The coverage record must
  // account for every omitted month and both links must retain the span.
  const output = task === 'chart' || task === 'file' || task === 'brief';
  const actual = output
    ? [...new Set([...query.periods, ...(result.coverage?.missing ?? [])])].sort()
    : query.periods;
  if (output) {
    const filter = '?s=' + encodeURIComponent(m.id) + '&from=' + first + '&to=' + last;
    if (
      !result.links.some((l) => l.href === '/api/series.csv' + filter) ||
      !result.links.some((l) => l.href === '/explore' + filter)
    )
      return;
  }
  if (
    query.intent !== 'series' ||
    query.measures.join() !== m.id ||
    actual.join() !== periods.join() ||
    (plan[2] && query.operation !== plan[2]) ||
    !result.citations.length
  )
    return;
  if (publisher && !result.citations.some((c) => c.id.startsWith(publisher + '-'))) return;
  if (result.kind === 'not_covered' && single) {
    // A question that gets no figure is not offered.
    if (!stands) return;
    const row = m.months.find((item) => item.period === first);
    if (row?.status !== 'missing' || row.value !== null) return result;
    const reason =
      (row.note ? row.note + ' ' : '') + 'A missing observation cannot establish a zero.';
    return { ...result, blocks: [prose('Why this month has no figure', reason), ...result.blocks] };
  }
  if (result.kind !== 'answer' || (availability && /\btotal\b/.test(found.labels[0] ?? ''))) return;
  if (fullMonth && !result.blocks.some((b) => b.type === 'calc' && b.unit === 'Bscf')) return;
  if (unit && !unit[3].test(result.title)) return;
  if (
    (task === 'percent' || /\b(percent|percentage|relative)\b/.test(text)) &&
    !result.title.includes('%')
  )
    return;
  if (task === 'brief' && !result.title.startsWith('Briefing')) return;
  return stands ? result : { offer: asked };
}
