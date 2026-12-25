import type { AskResponse, Context, Operation } from '../../assistant/contract.ts';
import { prose } from '../../assistant/respond/blocks.ts';
import { periodRange } from '../../shared/periods.ts';
import { propose } from './plan.ts';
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

const units = [
  [
    /\b(?:barrels (?:per|a|each) day|bpd|b\/d)\b/,
    'barrels per day',
    /^(k|m)b\/d$/,
    /\bbarrels (a|per) day\b/i,
  ],
  [/\b(?:mmscf (?:a|per) day|mmscf\/d)\b/, 'MMSCF per day', /^MMSCF$/, /\bMMSCF\/d\b/i],
  [
    /\b(?:million )?litres (?:a|per) day\b/,
    'million litres a day',
    /^million litres a day$/,
    /\bmillion litres (a|per) day\b/i,
  ],
  [/\b(?:in )?days\b/, '', /^days$/, /\bdays?\b/i],
  [/\b(?:in )?kb\/d\b/, '', /^kb\/d$/, /\bkb\/d\b/i],
  [/\b(?:in )?mmscf\b/, '', /^MMSCF$/, /\bMMSCF\b/i],
] as const;

export function series(q: string, ctx: Context, ask: (s: string) => AskResponse, left: LeftOver) {
  const time = dates(q);
  if (!time) return;
  const found = index(ctx).metric.match(time.text, 'metric');
  if (!found || found.ids.length !== 1) return;
  const m = ctx.measures.get(found.ids[0]!)?.measure;
  if (!m) return;
  // "How much was crude oil in March": the exact path reads this as a question about a price.
  if (left.asksPrice && m.id !== 'price-crude') return;
  // "When was crude oil highest": there the exact path reads the price as well, and for certain.
  if (left.readsAnother(m.id, found.labels.join(' '))) return;
  let text = found.text;
  const unit = units.find(([pattern]) => pattern.test(text));
  if (unit) {
    if (!unit[2].test(m.unit)) return;
    text = text.replace(unit[0], ' ').replace(/\s+/g, ' ').trim();
  }
  if (found.labels[0]?.startsWith('including ') && !unit?.[1].startsWith('barrels')) return;
  if (
    /\b(latest|current|today|why|before|after|yearly|next|annual|since|until|new|previous|or more|and then|every other)\b/.test(
      text,
    )
  )
    return;
  // An isolated year is not an invitation to invent a month or an aggregation.
  const task = propose(
    text,
    'difference change compare decrease increase higher lower more than rise fall gap vary vs move moved movement grew fell shift drop biggest largest show put stood stand level amount available published produced produce reported record recorded report put rate count output number daily during listed single quoted readings read data cover out ended were showing see missing percentage percent terms relative zero nil any no',
    left.figure(m.id),
  );
  if (!task) return;
  if (/\b(trade|trading|fetch)\b/.test(text) && m.id !== 'price-crude') return;
  if (/\blast\b/.test(text) && m.unit !== 'days') return;
  if (/\b(day|daily|rate)\b/.test(text) && m.quantity !== 'rate' && !unit?.[1]) return;
  if (/\b(volume|volumes)\b/.test(text) && m.quantity !== 'volume' && !unit?.[1]) return;
  if (/\b(count|tally)\b/.test(text) && m.quantity !== 'count') return;
  if (/\b(brief|briefing|summari[sz]e|summary)\b/.test(text) && task !== 'brief') return;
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
  const result = ask(
    [plan[1], m.name, span, unit?.[1] ? 'in ' + unit[1] : ''].join(' ').trim() + '?',
  );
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
  if (result.kind === 'not_covered' && single) {
    const row = m.months.find((item) => item.period === first);
    if (row?.status !== 'missing' || row.value !== null) return result;
    const reason =
      (row.note ? row.note + ' ' : '') + 'A missing observation cannot establish a zero.';
    return { ...result, blocks: [prose('Why this month has no figure', reason), ...result.blocks] };
  }
  if (result.kind !== 'answer') return;
  if (unit && !unit[3].test(result.title)) return;
  if (
    (task === 'percent' || /\b(percent|percentage|relative)\b/.test(text)) &&
    !result.title.includes('%')
  )
    return;
  if (task === 'brief' && !result.title.startsWith('Briefing')) return;
  return result;
}
