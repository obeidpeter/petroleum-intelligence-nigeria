// Only the composer completes a short follow-up. The worker still receives one ordinary question,
// never a transcript, an earlier figure or a decision about who may see it.
import { problemWith } from '../../../shared/asking.ts';
import {
  addMonths,
  formatPeriod,
  isPeriod,
  monthNames,
  monthsBetween,
  parsePeriod,
} from '../../../shared/periods.ts';
import { questionOf, type Choice, type Reading } from './reading.ts';
import type { Turn } from './talk.ts';

interface Subject {
  choice: Choice;
  month: string;
  unit?: string;
}

/** Only the last live answer can supply a subject. Never search backwards past a failed request,
 * a question back, several measures or a comparison. Restored answers are for display only. */
export function subjectOf(turn: Turn | undefined, choices: readonly Choice[]): Subject | undefined {
  if (!turn || turn.isKept || turn.isWaiting || turn.failure || turn.cameWithLink) return;
  const answer = turn.answer;
  if (!answer || answer.kind !== 'answer' || !answer.citations.length) return;
  const { query, coverage, blocks } = answer;
  if (!coverage || coverage.used !== 1 || coverage.expected !== 1 || coverage.missing.length)
    return;
  if (
    query?.intent !== 'series' ||
    !['point', 'latest', 'mean'].includes(query.operation) ||
    query.measures.length !== 1 ||
    query.periods.length !== 1
  )
    return;
  const [month] = query.periods;
  const choice = choices.find(({ id }) => id === query.measures[0]);
  if (!month || !isPeriod(month) || !choice || month < choice.from || month > choice.to) return;
  // A one-month average of a daily rate has the same time and measure as a point.
  const figure =
    query.operation === 'mean'
      ? blocks.find(
          (block) => block.type === 'calc' && Number.isFinite(block.value) && choice.hasTotal,
        )
      : blocks.find((block) => block.type === 'stat' && block.period === month);
  if (!figure || !('unit' in figure) || !figure.unit) return;
  // Retain a recognised conversion, never arbitrary words from the answer.
  const unit = unitOf(figure.unit.toLowerCase(), choice);
  if (query.operation === 'mean' && (!unit || !/(?:\/d|a day)$/.test(unit))) return;
  return { choice, month, ...(unit && unit !== normalUnit(choice.id) ? { unit } : {}) };
}

const gas =
  /^(?:gas(?:-(?:associated|nonassociated|field-use|flared|shrinkage|utilised|exports|supply|to-power|to-industry|to-commercial))?|domestic)$/;
const oil = /^(?:crude|combined|condensate|crude-cbn|crude-to-refineries)$/;
const fuel =
  /^(petrol|diesel|aviation-fuel|lpg)-(supply(?:-domestic)?|consumption|imports|stock-days)$/;

function normalUnit(id: string) {
  if (gas.test(id)) return /^gas-(?:supply|to-)/.test(id) ? 'Bscf/d' : 'MMSCF';
  if (oil.test(id)) return id.startsWith('crude-') ? 'mb/d' : 'kb/d';
  if (fuel.test(id) && !id.endsWith('stock-days'))
    return id.startsWith('lpg-') ? 'thousand tonnes a day' : 'million litres a day';
}

function unitOf(text: string, choice: Choice): string | undefined {
  const name = text.replace(/ (?:a day|per day|daily)$/, '/d');
  if (fuel.test(choice.id) && !choice.id.endsWith('stock-days')) {
    if (choice.id.startsWith('lpg-')) {
      if (name === 'thousand tonnes/d') return 'thousand tonnes a day';
      if (name === 'tonnes/d') return 'tonnes a day';
    } else {
      if (/^million lit(?:re|er)s\/d$/.test(name)) return 'million litres a day';
      if (/^lit(?:re|er)s\/d$/.test(name)) return 'litres a day';
    }
  }
  if (gas.test(choice.id)) {
    const match = /^(bscf|mmscf|(?:million|billion) (?:standard )?cubic feet)(\/d)?$/.exec(name);
    if (match) return (name.startsWith('b') ? 'Bscf' : 'MMSCF') + (match[2] ?? '');
  }
  if (oil.test(choice.id)) {
    if (/^(?:mb\/d|million barrels\/d)$/.test(name)) return 'mb/d';
    if (/^(?:kb\/d|thousand barrels\/d)$/.test(name)) return 'kb/d';
    if (/^(?:b\/d|bpd|barrels\/d)$/.test(name)) return 'barrels a day';
  }
}

const numbers = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const countOf = (text: string) =>
  /^(?:a|an)$/.test(text) ? 1 : /^\d{1,3}$/.test(text) ? Number(text) : numbers.indexOf(text);

/** Stay within the calendar the worker can read, including when crossing a year boundary. */
function shift(month: string, count: number) {
  if (count < -monthsBetween('1950-01', month) || count > monthsBetween(month, '2099-12')) return;
  return addMonths(month, count);
}

function distance(text: string) {
  const [, count = 'one', unit] = /^(?:([a-z]+|\d+) )?(month|year|quarter)s?$/.exec(text) ?? [];
  if (/^(?:months|years|quarters)$/.test(text)) return;
  const n = countOf(count);
  return unit && n > 0 ? n * (unit === 'year' ? 12 : unit === 'quarter' ? 3 : 1) : undefined;
}

const before = /^(?:previous|preceding|earlier|before|back|backwards?|ago|prior|last)$/;

/** A bare month inherits the year. A relative date counts from the published month, never today. */
function monthOf(text: string, anchor: string): string | undefined {
  const value = text
    .replace(/^(?:in |for |during )?(?:the )?(?:very )?/, '')
    .replace(/^(previous|next|following|preceding) one$/, '$1 month')
    .replace(/^([a-z]+) after (?:that|this|it)$/, 'next $1')
    .replace(/^([a-z]+) before (?:that|this|it)$/, 'previous $1')
    .replace(
      /^([a-z]+) (?:a|one) year (earlier|later)$/,
      (_, name: string, side: string) =>
        name + ' ' + (parsePeriod(anchor).year + (side === 'earlier' ? -1 : 1)),
    );
  if (
    /^(?:(?:what was it )?when the new year (?:began|started)|start of the (?:next|new) year)$/.test(
      value,
    )
  )
    return shift(anchor, 13 - parsePeriod(anchor).month);
  if (isPeriod(value)) return value;
  const same = /^same month (?:in |of )?(\d{4})$/.exec(value);
  if (same) {
    const period = same[1] + anchor.slice(4);
    return isPeriod(period) ? period : undefined;
  }
  // Several preceding/following months are a span, never a single endpoint.
  if (/^(?:next|previous|preceding|following|last) .+ months$/.test(value)) return;
  const relative = value
    .replace(/^same month (?:in )?(?:the )?/, '')
    .replace(/^back up /, 'back ')
    .replace(/^(go|move|jump|step|skip|roll|look|take) (?:it|that|this|me) /, '$1 ')
    .replace(/ (?:it|that|this)$/, '');
  const move =
    /^(?:(?:go|move|jump|step|skip|roll|look|take) )?(back(?:wards?)?|ahead|forwards?|previous|preceding|prior|following|next|last) (?:by )?(?:exactly )?(.+)$/.exec(
      relative,
    );
  const after = /^(.+?) (before|after|earlier|later|back|ahead|ago|on)$/.exec(relative);
  const direction = move?.[1] ?? after?.[2];
  const delta = distance(move?.[2] ?? after?.[1] ?? '');
  if (direction && delta) return shift(anchor, before.test(direction) ? -delta : delta);
  const [, which, name, year] =
    /^(?:(previous|next|last|following) )?([a-z]+)\.?(?: (\d{4}))?$/.exec(value) ?? [];
  if (!name || (which && year)) return;
  const index = monthNames.findIndex((month) => {
    const full = month.toLowerCase();
    return full === name || full.slice(0, 3) === name || (full === 'september' && name === 'sept');
  });
  if (index === -1) return;
  const period = (year ?? anchor.slice(0, 4)) + '-' + String(index + 1).padStart(2, '0');
  if (!isPeriod(period)) return;
  if (which && before.test(which) && period >= anchor) return shift(period, -12);
  if (which && !before.test(which) && period <= anchor) return shift(period, 12);
  return period;
}

type SpanReading = Extract<Reading, { show: string }>;

/** Totals, averages and monthly lists for a calendar span or an anchored run of months. */
function spanOf(text: string, { choice, month }: Subject): SpanReading | undefined {
  // Read the position of the period separately from the ranking operation.
  const which =
    /^(?:which|what) month (?:of|in|during) (.+?) (?:had|saw|was|recorded) (?:the )?(.+)$/.exec(
      text,
    );
  const rankText = which ? which[2] + ' in ' + which[1] : text;
  const rank =
    /^(?:the )?(highest|lowest|peak|maximum|minimum)(?: monthly)?(?: (figure|value|price|level|rate|volume|count|month))?(?: and (?:what was it|the month|when))? (?:in|of|for|over|during) (.+)$/.exec(
      rankText,
    );
  if (rank?.[3]) {
    if (rank[2] === 'price' && choice.id !== 'price-crude') return;
    if (rank[2] === 'count' && !choice.id.startsWith('rigs-')) return;
    if ((rank[2] === 'rate' || rank[2] === 'volume') && !choice.hasTotal) return;
    text = rank[3];
  }
  const verb =
    /^(?:the )?(add up|sum|total|average|mean|list|monthly figures|month-by-month (?:figures|prices|values))(?: (?:it|that))? (?:over |for |across |of |in |during )?/.exec(
      text,
    );
  const action = verb?.[1] ?? '';
  if (rank && action) return;
  const show = rank
    ? /^(?:highest|peak|maximum)$/.test(rank[1] ?? '')
      ? 'max'
      : 'min'
    : /^(?:add up|sum|total)$/.test(action)
      ? 'sum'
      : /^(?:average|mean)$/.test(action)
        ? 'mean'
        : 'each';
  if (show === 'sum' && !choice.hasTotal) return;
  const range = text.slice(verb?.[0].length ?? 0);
  if (range.startsWith('all three months of ') && !range.endsWith('quarter')) return;
  const rest = range.replace(
    /^(?:all three months of )?(?:the |that |this )?(?:whole |full |entire )?/,
    '',
  );
  const calendar = /^(?:(previous|next|preceding|following|same) )?(quarter|year)$/.exec(rest);
  let start: number;
  let length: number;
  if (calendar) {
    length = calendar[2] === 'quarter' ? 3 : 12;
    const offset = calendar[1] ?? 'same';
    start =
      (offset === 'same' ? 0 : before.test(offset) ? -length : length) -
      ((parsePeriod(month).month - 1) % length);
  } else {
    const run =
      /^(?:(last|past|previous|preceding|next|following|trailing) )?(\w+) months(?: (ending (?:there|then|in that month|that month)|up to and including (?:that one|that month|then)|including (?:it|that month)|before that|after that))?(?: (?:one by one|by month|month by month|individually))?$/.exec(
        rest,
      );
    if (!run || (!run[1] && !run[3])) return;
    length = countOf(run[2] ?? '');
    if (length < 2 || length > 120) return;
    const forward = run[1] === 'next' || run[1] === 'following';
    if (forward && run[3] && run[3] !== 'after that') return;
    if (!forward && run[1] && run[3] === 'after that') return;
    const exclude =
      run[3] === 'before that' || (!run[3] && /^(?:previous|preceding)$/.test(run[1] ?? ''));
    start = forward || run[3] === 'after that' ? 1 : (exclude ? 0 : 1) - length;
  }
  const from = shift(month, start),
    to = shift(month, start + length - 1);
  return from && to ? { measure: choice.id, show, from, to } : undefined;
}

function comparisonOf(text: string, month: string) {
  const value = text.replace(
    / (?:with the direction|in (?:the )?same units?|in percent|as a percentage)$/,
    '',
  );
  const plain =
    /^(?:(?:compare(?:d| (?:it|that|this)(?: figure)?)?|how (?:does|did) (?:it|that|this) compare) (?:with|to|against)|vs\.?|versus) (.+)$/.exec(
      value,
    );
  const change = value
    .replace(/^(?:what (?:was|is) |what |by how much |how much |how )?(?:(?:the|its) )?/, '')
    .replace(
      /\b(?:increase or decrease|decrease or increase|rise or fall|gain or loss)\b/,
      'change',
    )
    .replace(
      /^(?:did (?:it|that|we) (?:gain or lose|rise or fall|change) |change )((?:year|month)[- ](?:over|on)[- ](?:year|month))$/,
      '$1 change',
    );
  const rate =
    /^(?:(?:percentage|percent|%) )?(year[- ](?:on|over)[- ]year|month[- ](?:on|over)[- ]month|yoy|mom)(?: (?:percentage|percent|%))? (?:change|difference)$/.exec(
      change,
    );
  const delta =
    /^(?:(?:absolute|percentage|percent|%) )?(?:change|difference|did (?:it|that) change)(?: was (?:it|that|this))? (from|since|to|going into|compared (?:with|to)|against|versus|vs\.?) (.+)$/.exec(
      change,
    );
  const higher =
    /^(?:higher or lower|lower or higher|more or less|less or more) (?:was|is) (.+)$/.exec(change);
  const target = rate
    ? shift(month, /^(?:year|yoy)/.test(rate[1] ?? '') ? -12 : -1)
    : monthOf(plain?.[1] ?? delta?.[2] ?? higher?.[1] ?? '', month);
  if (!target || target === month) return;
  // The worker computes later minus earlier. Don't reverse an explicit direction.
  const forward = /^(?:to|going into)$/.test(delta?.[1] ?? '');
  if (delta && (forward ? target < month : target > month)) return;
  if (higher && target < month) return;
  return { target, percent: /(?:percent|%)/.test(text) };
}

const products = new Map([
  ['petrol', 'petrol'],
  ['pms', 'petrol'],
  ['gasoline', 'petrol'],
  ['diesel', 'diesel'],
  ['ago', 'diesel'],
  ['aviation fuel', 'aviation-fuel'],
  ['jet fuel', 'aviation-fuel'],
  ['atk', 'aviation-fuel'],
  ['cooking gas', 'lpg'],
  ['lpg', 'lpg'],
]);
const metrics = new Map([
  ['supply', 'supply'],
  ['imports', 'imports'],
  ['imported', 'imports'],
  ['from abroad', 'imports'],
  ['local', 'supply-domestic'],
  ['locally refined', 'supply-domestic'],
  ['supplied locally', 'supply-domestic'],
  ['domestic', 'supply-domestic'],
  ['locally supplied', 'supply-domestic'],
  ['total supply', 'supply'],
  ['consumption', 'consumption'],
  ['stock', 'stock-days'],
  ['stock days', 'stock-days'],
  ['stock cover', 'stock-days'],
  ['days of cover', 'stock-days'],
  ['days of stock', 'stock-days'],
  ['domestic supply', 'supply-domestic'],
]);
const gasNames = new Map([
  ['associated', 'gas-associated'],
  ['ag', 'gas-associated'],
  ['nag', 'gas-nonassociated'],
  ['non-associated', 'gas-nonassociated'],
  ['nonassociated', 'gas-nonassociated'],
  ['non associated', 'gas-nonassociated'],
  ['exports', 'gas-exports'],
  ['exported', 'gas-exports'],
  ['used in the field', 'gas-field-use'],
  ['gas used in the field', 'gas-field-use'],
  ['produced', 'gas'],
  ['went up in flames', 'gas-flared'],
  ['burned off', 'gas-flared'],
  ['burnt off', 'gas-flared'],
  ['export sales', 'gas-exports'],
  ['sold abroad', 'gas-exports'],
  ['sold domestically', 'domestic'],
  ['sold locally', 'domestic'],
  ['domestic', 'domestic'],
  ['flared', 'gas-flared'],
  ['flare', 'gas-flared'],
  ['export', 'gas-exports'],
  ['sell abroad', 'gas-exports'],
  ['sell locally', 'domestic'],
  ['sell domestically', 'domestic'],
  ['utilise', 'gas-utilised'],
  ['utilize', 'gas-utilised'],
  ['use in the field', 'gas-field-use'],
  ['utilised', 'gas-utilised'],
  ['utilized', 'gas-utilised'],
  ['gross', 'gas'],
  ['commercial', 'gas-to-commercial'],
  ['power', 'gas-to-power'],
  ['industrial', 'gas-to-industry'],
  ['industry', 'gas-to-industry'],
]);

/** Short labels inherit only the dimension that their family shares. */
function relativeMeasure(id: string, name: string): string | undefined {
  const [, product, metric] = fuel.exec(id) ?? [];
  if (product && metric) {
    if (products.has(name)) return products.get(name) + '-' + metric;
    const part = name
      .replace(/ (?:per day|a day|daily)$/, '')
      .replace(/ (?:volumes?|component|portion|part|amount)$/, '');
    if (metrics.has(part)) return product + '-' + metrics.get(part);
  }
  if (gas.test(id))
    return gasNames.get(
      name
        .replace(/^(?:amount |supplied to |went to |sent to |delivered to )/, '')
        .replace(/ (?:portion|part|users|customers|plants|sector|output)$/, ''),
    );
  if (id.startsWith('rigs-')) {
    const status = name.replace(/^(?:were |are )?(?:on )?/, '').replace(/ (?:ones|rigs)$/, '');
    if (/^(?:moving|stacked|active|standby|total)$/.test(status)) return 'rigs-' + status;
    if (
      /^(?:(?:altogether|in all|in total) )?(?:(?:across|including) )?all (?:categories|types|statuses|rigs)$/.test(
        name,
      ) ||
      /^(?:altogether|in total|in all|(?:overall |total )?(?:fleet size|rigs combined))$/.test(name)
    )
      return 'rigs-total';
  }
  if (id === 'combined') {
    if (/^(?:strip out|exclude|remove|without|take out|minus) condensate$/.test(name))
      return 'crude';
    if (/^(?:strip out|exclude|remove|without|take out|minus) crude(?: oil)?$/.test(name))
      return 'condensate';
  }
  if (id === 'crude' && /^(?:include|including|add|with|plus) condensate$/.test(name))
    return 'combined';
}

function isMonthlyTotal(text: string, choice: Choice): boolean {
  if (!choice.hasTotal) return false;
  const total = text
    .replace(
      /^(?:what (?:was|is) |how much (?:was|is) (?:that|it) |what (?:does|did) (?:that|it) (?:work out|add up) to |(?:convert|turn) (?:the daily rate|that|it) (?:into|to) )/,
      '',
    )
    .replace(/^(?:the )?(?:monthly total|total (?:amount|volume)|total)(?: |$)/, '')
    .replace(
      /^(?:for |over |across |in |of )?(?:the |that |this )?(?:whole |full |entire )?month(?: |$)/,
      '',
    )
    .replace(/ (?:that|this) month$/, '')
    .replace(/^in /, '')
    .replace(/^(million|thousand)s of /, '$1 ');
  if (
    !/(?:whole|full|entire) month|monthly total|total .*month|total for (?:the|that|this) month/.test(
      text,
    )
  )
    return false;
  if (!total) return true;
  if (oil.test(choice.id)) return total === 'million barrels';
  if (gas.test(choice.id)) return total === (normalUnit(choice.id) === 'Bscf/d' ? 'bscf' : 'mmscf');
  return (
    fuel.test(choice.id) &&
    total === (choice.id.startsWith('lpg-') ? 'thousand tonnes' : 'million litres')
  );
}

/** Match the whole phrase. An extra place, condition or instruction must reach the worker intact. */
export function followUp(
  question: string,
  subject: Subject | undefined,
  choices: readonly Choice[],
): string | undefined {
  if (!subject || problemWith(question)) return;
  const { choice, month } = subject;
  const text = question.toLowerCase().replace(/[?.]$/, '').replace(/, /g, ' ').trim();
  let rest = text
    .replace(
      /^(?:and |now )?(?:please )?(?:(?:can|could|would|may) (?:you |i (?:get|have|see) ))?/,
      '',
    )
    .replace(/ (?:please|for me|as well|too)$/, '')
    .replace(
      /^(?:(?:what|how) about |(?:do |show |give me )?(?:the )?same (?:month |thing |figure |number |question )?(?:but )?for |(?:what was|what is|how much was|show me) (?:it|that|the figure) (?:in|for) |switch to |(?:switch|change) (?:that|this|it) to |(?:give me|give|show me|show|calculate|work out) )/,
      '',
    );
  const convert =
    /^(?:(?:(?:convert|turn|give|express|show|put)(?: me)? )?(?:it|that|this|the (?:same )?(?:figure|amount|rate|volume)) )?(?:in|as|to|into) (.+)$/.exec(
      rest,
    );
  const unit = unitOf(convert?.[1] ?? rest, choice);
  if (unit && unit === normalUnit(choice.id))
    return checked(questionOf({ measure: choice.id, month, against: '' }, [choice]));
  if (unit)
    return checked(
      'What was ' + choice.inText + ' in ' + formatPeriod(month) + ' in ' + unit + '?',
    );

  // A daily rate and a monthly volume are different requests. The worker knows how many days
  // to use, which units belong to each measure and which totals it can actually calculate.
  if (isMonthlyTotal(rest, choice))
    return checked('What was the total of ' + choice.inText + ' in ' + formatPeriod(month) + '?');

  // Only a unit from this measure's family can be detached from the question. Leave a place
  // such as “in Rivers” in place so it cannot turn into a national figure.
  const sameUnit = / in (?:the )?same units?$/.test(rest);
  if (sameUnit) rest = rest.replace(/ in (?:the )?same units?$/, '');
  const at = rest.lastIndexOf(' in ');
  const howMany = /^how many (.+?) did (?:it|we|that) (.+)$/.exec(rest);
  const requested = unitOf(howMany?.[1] ?? (at > 0 ? rest.slice(at + 4) : ''), choice);
  if (requested) rest = howMany ? 'did it ' + howMany[2] : rest.slice(0, at);

  const comparison = comparisonOf(rest, month);
  const span = comparison ? undefined : spanOf(rest.replace(/^what (?:was|is) /, ''), subject);
  let period = comparison?.target ?? (span ? undefined : monthOf(rest, month));
  let measure = choice;
  if (!period && !span) {
    // Bind elliptical quantities to the prior record. Any unconsumed condition prevents a match.
    let name = rest
      .replace(/^how much (?:of (?:that|it|this)|gas|natural gas) did (?:we|nigeria) /, '')
      .replace(/^how much (?:gas|natural gas|of (?:it|that|this)) (?:was |is )?/, '')
      .replace(
        /^(?:how much|how many|what amount|what volume) (?:(?:of (?:it|that|this) )?(?:was|is|were|are) )?/,
        '',
      )
      .replace(/^(?:what was|what is) the (?=(?:imported|local|domestic|overall|total|other) )/, '')
      .replace(sameUnit ? /^what (?:portion|part) / : /^$/, '')
      .replace(/ (?:instead|too|as well)$/, '')
      .replace(/ (?:in |for )?(?:(?:the |that )?same|that) (?:month|period)$/, '')
      .replace(/^(?:for |but for )?(?:the |just |only )?/, '')
      .replace(/ alone$/, ' only');
    if (
      text === rest &&
      name === rest &&
      !/^(?:strip out|exclude|include|remove|with|without|add|take out|minus|plus) /.test(name)
    )
      return;
    // A switch can also name a different month. Account for the entire date before
    // resolving the product, so that a place or an additional constraint stays intact.
    const dated = /^(.+) (?:in|for|during) (.+)$/.exec(name);
    const when = dated && monthOf(dated[2] ?? '', month);
    if (when) {
      period = when;
      name = dated[1] ?? '';
    }
    const [, , metric] = fuel.exec(choice.id) ?? [];
    if (
      metric &&
      /^other (?:fuel|product)$/.test(name) &&
      /^(?:stock-days|imports|consumption|supply)$/.test(metric)
    )
      return checked(
        'What was ' +
          (metric === 'stock-days' ? 'stock' : metric) +
          ' in ' +
          formatPeriod(period ?? month) +
          '?',
      );
    const relative = relativeMeasure(choice.id, name);
    const [other, ambiguous] = choices.filter((item) =>
      relative
        ? item.id === relative
        : [item.name, ...(item.aliases ?? [])].some((alias) => alias.toLowerCase() === name),
    );
    if (!other || ambiguous) return;
    measure = other;
  }

  const target = period ?? month;
  const from = span?.from ?? target;
  const pin =
    measure.id === 'crude' && from < measure.from && choices.some(({ id }) => id === 'crude-cbn');
  const inText = measure.inText + (pin ? ' from NUPRC' : '');
  let next = questionOf(
    span ?? { measure: measure.id, month: target, against: comparison ? month : '' },
    [{ ...measure, inText }],
  );
  if (comparison?.percent) {
    if (measure.id.endsWith('-share')) return;
    const [start, end] = month < target ? [month, target] : [target, month];
    next =
      'What was the percentage change in ' +
      inText +
      ' from ' +
      formatPeriod(start) +
      ' to ' +
      formatPeriod(end) +
      '?';
  }
  if (span?.show === 'sum' && requested && !/^(?:Bscf|MMSCF)$/.test(requested)) return;
  const previous = subject.unit ?? normalUnit(choice.id);
  const wanted = requested ?? (sameUnit ? previous : subject.unit);
  const converted = wanted && unitOf(wanted.toLowerCase(), measure);
  if ((requested || sameUnit) && wanted && !converted) return;
  // Native units already appear at source precision. An explicit conversion to the native
  // unit can round a change needlessly, e.g. from two decimals to whole kb/d.
  const carry = converted === normalUnit(measure.id) ? undefined : converted;
  if (carry && span?.show === 'sum' && (carry === 'MMSCF' || carry === 'Bscf'))
    next = next.slice(0, -1) + ' in ' + carry + '?';
  if (carry && span?.show !== 'sum') next = next.slice(0, -1) + ' in ' + carry + '?';
  return checked(next);
}

const checked = (question: string) => (problemWith(question) ? undefined : question);
