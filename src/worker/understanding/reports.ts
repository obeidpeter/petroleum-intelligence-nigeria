// Closed reporting clauses. This is a grammar for the sentence *around* one
// bound measure. Never strip unmatched qualifiers and retry. A failure leaves the
// previous interpretation (including any refusal or confirmation) in place.
import type { Measure } from '../../shared/measures.ts';
import { propose, type Proposal } from './plan.ts';
import { namesOwner, type Left } from './usage.ts';

const published =
  '(?:recorded|supplied in the report|reported|published|listed|given|shown|put down)';
const point = new RegExp(
  '^(?:' +
    [
      '(?:what|which) (?:figure|number|value|amount|reading|rate|volume|count) (?:was |is )?' +
        published +
        ' (?:for|as) (?:the )?metric',
      'what (?:do|did|does) (?:the |our |your )?(?:published |official |public )?(?:figures|data|records?|report|table|numbers) (?:show|say|give|list) (?:for|about) (?:the )?metric',
      'what (?:did|does) (?:we|nigeria|the report|the table|the data|the records) (?:put|report|record|list|show|publish|give) (?:as |for )?(?:the )?metric',
      '(?:what|which) (?:was|were|is|are) (?:the )?(?:reported |published |recorded )?(?:(?:figure|number|value|count|rate|volume|amount|quantity|reading) (?:for|of) )?(?:the )?metric(?: (?:figure|level|value|number|amount|volume|rate|count))?',
      '(?:how much|how many|what (?:volume|quantity|amount)(?: of)?) (?:of )?(?:the )?metric(?: (?:was |were )?(?:' +
        published +
        '|there))?',
      '(?:(?:give|tell|show|find) me |show |i (?:need|want|would like) |can i (?:get|have|see) )?(?:the )?(?:(?:reported |recorded |published )?(?:figure|number|value|rate|volume|amount|count|data) (?:for|of) )?(?:the )?metric(?: (?:figure|rate|number|volume|count))?',
      'what (?:was|is) (?:the )?metric (?:recorded|reported|published) as',
      'what did (?:the )?metric (?:come to|amount to|stand at|total)',
      'how (?:high|large) was (?:the )?metric',
      'what rate of metric',
      '(?:what|which) metric',
    ].join('|') +
    ')$',
);

const daily =
  /\b(?:(?:average )?daily(?: rate| figure| average)?|(?:a|each|per) day|on (?:an )?average (?:day|per day))\b/;
const publicData =
  '(?:the )?(?:public |official |published )?(?:data|report|records|figures|table)';
const source = new RegExp(
  '^(?:according to|based on|using|from) (' +
    publicData +
    '|nuprc|nmdpra|cbn) | (?:according to|based on|as reported by|as published by) (' +
    publicData +
    '|nuprc|nmdpra|cbn)$',
);

const shapes: readonly [RegExp, Proposal['task'], string][] = [
  [
    /^(?:how (?:much )?did (?:the )?metric (?:change|move|vary|compare)|(?:what was )?(?:the )?(?:difference|change) in (?:the )?metric|compare (?:the )?metric) (?:from period to|between period and|in period (?:and|vs|versus)) period$/,
    'change',
    'how did metric compare in period and period',
  ],
  [
    /^(?:(?:what was )?(?:the )?(?:percentage|percent) change in (?:the )?metric|how (?:did (?:the )?metric change in (?:percentage|percent) terms|much did (?:the )?metric change in percent)) (?:from period to|between period and) period$/,
    'percent',
    'percentage change in metric between period and period',
  ],
  [
    /^(?:(?:what was |give me |calculate )?(?:the )?(?:total|combined)(?: volume| amount)? (?:of |for )?(?:the )?metric|how much metric(?: in total| altogether)?|add up (?:the )?metric) (?:over |in |for |during |across )?period(?: in total)?$/,
    'sum',
    'total volume of metric for period',
  ],
  [
    /^(?:(?:what was |give me |calculate )?(?:the )?(?:average|mean)(?: monthly)? (?:of |for )?(?:the )?metric|what did (?:the )?metric average) (?:over |in |for |during |across )?period$/,
    'mean',
    'what was the average metric in period',
  ],
  [
    /^(?:which|what) month (?:of |in |during )?period (?:had|saw|recorded) (?:the )?(?:most|highest|largest)(?: amount of| volume of| level of)? metric$|^(?:in which month|when) (?:did metric peak|was metric (?:at its )?highest) (?:in |during )?period$/,
    'high',
    'when was metric highest in period',
  ],
  [
    /^(?:which|what) month (?:of |in |during )?period (?:had|saw|recorded) (?:the )?(?:least|lowest|smallest)(?: amount of| volume of| level of)? metric$|^(?:in which month|when) was metric (?:at its )?lowest (?:in |during )?period$/,
    'low',
    'when was metric lowest in period',
  ],
  [
    /^(?:(?:(?:show|make|draw|give|plot|create)(?: me)? )?(?:a )?(?:line |monthly )?(?:chart|graph|plot)(?: of| for| showing)?|plot|graph|chart) (?:the )?(?:monthly )?metric (?:in |during |over |for |across )?period$/,
    'chart',
    'draw me a graph of metric for period',
  ],
  [
    /^(?:export|download|give me|i need|can i get|can i download) (?:(?:a )?(?:monthly )?(?:csv|spreadsheet)(?: file)? (?:of|for|with) |(?:as )?(?:a )?csv )?(?:the )?(?:monthly )?metric(?: data| figures)?(?: as (?:a )?csv)? (?:in |for |during |over )?period(?: (?:in|as) (?:a )?(?:csv|spreadsheet)(?: file)?)?$/,
    'file',
    'export metric for period',
  ],
  [
    /^(?:(?:write|draft|prepare|give|send)(?: me)? (?:a )?(?:short |brief )?(?:briefing(?: note)?|brief|summary) (?:for|of|on)|summari[sz]e|brief me on) (?:the )?metric (?:in |for |over |during )?period$/,
    'brief',
    'write a short briefing covering metric in period',
  ],
];

export function reportReading(
  sentence: string,
  m: Measure,
  single: boolean,
  left: Left,
  unit?: string,
): Proposal | undefined {
  if (
    sentence.split(' ').length > 31 ||
    namesOwner(sentence.replace(/\b(?:nuprc|nmdpra|cbn|nigeria)\b/g, ''), left)
  )
    return;
  let text = sentence
    .replace(
      /^(?:(?:can|could|would) you )?(?:find|show|pull|look up|fetch|give)(?: me)? (?:the )?metric (?:figure|number|value) from period$/,
      'metric in period',
    )
    .replace(
      /^(?:can|could) (?:i|we) (?:see|have|get) (?:the )?(?:monthly )?metric (?:figure|value) (?:for|in) period$/,
      'metric in period',
    )
    .replace(
      /^what (?:amount|quantity|volume) (?:of )?metric (?:did (?:we|nigeria) (?:record|report)|was recorded) in period$/,
      'what quantity of metric in period',
    )
    .replace(
      /^what (?:did|does) (?:the )?(?:record|report|table) (?:list|show|give|record) (?:for|as) metric (?:for|in) period$/,
      'what did the report show for metric in period',
    )
    .replace(/^looking back to period (.+?) that month$/, '$1 in period')
    .replace(/ (?:in|from) (?:the )?monthly (?:report|table|data|figures)( please)?$/, '')
    .replace(
      /^(?:for (?:an? |the |my |our )?(?:investor update|presentation|slide|dashboard|table|research|statistical annex|newsletter|column|report|memo|spreadsheet) )(?=i need|what |give |show |how )/,
      '',
    )
    .replace(/ for (?:a |my |the )?(?:slide|report|newsletter|table|memo|presentation)$/, '')
    .replace(
      /^(?:for|in|during) period (what (?:does|did) (?:nuprc|nmdpra|cbn) .+)$/,
      '$1 in period',
    )
    .replace(/^(?:do we have|can i get) (?:a |the )?(?:figure|value|number) for /, 'show ')
    .replace(/^(?:can|could|will) you (?:quickly )?(?:check|look up|pull|find) /, 'show ')
    .replace(/^(?:need|looking for|pull|find|check) /, 'show ')
    .replace(
      /^what (?:figure |number )?should i (?:use|put|enter) (?:for|in) (?:the )?period metric(?: column| cell)?$/,
      'metric in period',
    )
    .replace(
      /^what (?:did|does) (?:the )?fact sheet put (.+?) at (?:for|in) period$/,
      'what does the fact sheet report for $1 in period',
    )
    .replace(/\bwhole period (?:volume|amount) of metric$/, 'volume of metric in period')
    .replace(/ (?:according to|as reported by) the regulator$/, (suffix) =>
      m.sources[0]?.match(/^(nuprc|nmdpra)-/) ? '' : suffix,
    )
    .replace(/(?: by month| month by month| for each month| separately by month)$/, '')
    .replace(/\bby month (?:in|for) period$/, 'for period')
    .replace(/^(?:please |kindly )?(?:(?:could|would|can) you (?:please )?)?/, '')
    .replace(/ please$/, '')
    .replace(
      /^(?:for (?:the |a )?(?:monthly |weekly |annual )?(?:brief|briefing|report|statistical annex|presentation|memo|article|dashboard|table|spreadsheet|chart|research) )(?=i need |give me |what |how |show me )/,
      '',
    )
    .replace(
      /^(?:using|from|based on|according to) (?:the )?monthly (?:gas )?(?:data|reports?|table|records|figures) /,
      '',
    )
    .replace(
      / (?:from|in) (?:the |its )?(?:monthly )?(?:gas accounts|monthly reports?|monthly data) (?=for period)/,
      ' ',
    )
    .replace(/\bper cent\b/g, 'percent')
    .replace(/\bfor the month$/, '')
    .trim();
  if (m.id === 'gas-shrinkage')
    text = text.replace(
      /^how much metric did nuprc (?:report|record) (?:on|for) gas in period$/,
      'what did nuprc report for metric in period',
    );
  // Fact sheets and status reports do not have the same publisher.
  if (/\bfact sheets?\b/.test(text)) {
    if (!m.sources[0]?.startsWith('nmdpra-')) return;
    text = text
      .replace(
        /^what (?:did|does) (?:the )?period fact sheet (?:give|show|report|list) for (.+)$/,
        'what was $1 in period',
      )
      .replace(
        /^what (?:does|did) (?:the )?(?:regulator )?fact sheet (?:give|show|report|list) for /,
        'what was ',
      )
      .replace(/ according to (?:the )?fact sheets?$/, '')
      .replace(/^in (?:the )?period fact sheet /, 'in period ');
  }
  if (m.unit === 'Bscf/d') text = text.replace(/\bon a daily basis\b/, 'per day');
  if (m.quantity === 'rate' || unit?.includes('per day')) {
    text = text
      .replace(
        /\b(?:the )?average (?:amount|volume) of metric (?:each|per|a) day\b/,
        'the daily rate of metric',
      )
      .replace(/\baverage daily (?:rate|figure) (?:of|for) metric\b/, 'rate of metric')
      .replace(/\bdaily (?:figure |rate )?for metric\b/, 'rate of metric')

      .replace(/\bdaily metric\b/, 'rate of metric');
    if (!single && m.quantity === 'rate')
      text = text
        .replace(/\bday weighted average\b/, 'average')
        .replace(/\baverage rate of metric\b/, 'average metric');
  }
  text = text
    .replace(
      /\b(?:the )?period ((?:rate|figure|number|value) (?:of|for) (?:rate of )?metric|(?:rate of )?metric)(?: figure| number)?$/,
      '$1 in period',
    )
    .replace(/^do you have (?:the )?/, 'show ')
    .replace(/\b(?:rate|figure|number) for rate of metric\b/, 'rate of metric')
    .replace(/\b(?:national|nigeria|nigerian) (?=metric\b)/, '')
    .replace(/\bperiod altogether$/, 'period in total')
    .replace(/^how much metric altogether in period$/, 'how much metric in period');

  // A named regulator is a constraint, not an introductory filler word.
  for (const publisher of ['nuprc', 'nmdpra', 'cbn']) {
    if (!new RegExp('\\b' + publisher + '\\b').test(text)) continue;
    if (!m.sources[0]?.startsWith(publisher + '-')) return;
    text = text.replace(new RegExp('^(what (?:did|does) )' + publisher + ' '), '$1the report ');
  }
  text = text
    .replace(source, '')
    .replace(/\bon a daily basis\b/, 'per day')
    .replace(
      /^(what (?:do|does|did) (?:the )?(?:official |published |public )?(?:report|records|figures|data) (?:show|list|say) for )period metric$/,
      '$1metric in period',
    )
    .replace(/\b(?:nuprc|nmdpra|cbn) (?=(?:reported |published )?metric\b)/, '');
  if (
    single &&
    /^(?:was|is) (?:the )?metric (?:actually |really |reported as )?(?:nil|zero) (?:in|for|during) period$/.test(
      text,
    )
  ) {
    const zero = propose('was metric really zero in period');
    return zero?.stands && zero.task === 'zero' ? zero : undefined;
  }
  if (
    single &&
    /^did (?:the )?period (?:report|table) (?:list|show|record) any metric$/.test(text)
  ) {
    const plan = propose('did we record any metric for period');
    return plan?.stands && plan.task === 'zero' ? plan : undefined;
  }
  const type = m.quantity;
  if (!single && type === 'rate')
    text = text.replace(/\b(?:highest|lowest) daily metric\b/, (v) => v.replace('daily ', ''));
  if (/\b(?:count|tally)\b/.test(text) && type !== 'count') return;
  if (/\b(?:volume|quantity)\b/.test(text) && type !== 'volume' && type !== 'rate') return;
  if (/\b(?:rate|daily|day)\b/.test(text) && type !== 'rate' && !unit?.includes('per day')) return;
  if (/\b(?:how many)\b/.test(text) && type !== 'count' && !unit) return;
  if (/\b(?:total|combined|in total)\b/.test(text) && type !== 'volume') return;
  if (!single && type === 'rate') text = text.replace(/\baverage daily (?=metric\b)/, 'average ');
  // "Value of production" may be revenue. A physical unit does not
  // answer a question about money.
  if (/\bvalue of\b/.test(text) && type !== 'price') return;
  if (single) {
    // One published rate is a point, even if its basis is a daily average.
    text = text
      .replace(/^(?:in|for|during) period (.+)$/, '$1 in period')
      .replace(
        /^(?:what (?:was|were) |show me |give me )?(?:the )?period metric(?: figure| value| number)?$/,
        'metric in period',
      );
    const match =
      /^(.+?)(?: (?:in|for|during|of))? period(?: (?:on an average day|each day|per day|a day|daily))?$/.exec(
        text,
      );
    if (!match) return;
    let clause = match[1]!
      .replace(/^(what (?:was|is) )nigeria (?=daily |average daily )/, '$1')
      .replace(/\b(?:monthly|national|nigerian|nigeria) (?=metric\b)/, '');
    if (type === 'rate' || unit?.includes('per day')) {
      clause = clause
        .replace(daily, 'rate')
        .replace(/^how much (?:of )?metric rate$/, 'how much metric')
        .replace(/\brate metric\b/, 'rate of metric');
    }
    if (!point.test(clause)) return;
    if (/^(?:what|which) metric$/.test(clause) && type !== 'share') return;
    // The one-month frame has no unresolved action word. Encode the
    // checked clause as a question for the same trained reporting intent.
    const proposed = propose(
      clause.startsWith('how much')
        ? 'how much was metric in period'
        : 'what did we record for metric in period',
    );
    return proposed?.stands && proposed.task === 'point' ? proposed : undefined;
  }
  // Keep explicit pairs distinct from a contiguous range. A monthly peak
  // or total may consume a full range, never just a disconnected pair.
  for (const [pattern, task, wording] of shapes) {
    const pair = task === 'change' || task === 'percent';
    let form = pair
      ? text
      : text.replace(
          /\b(?:(?:from |covering )?period (?:to|through)|between period and) period\b/,
          'for period',
        );
    if (!pair) form = form.replace(/^(?:in |for |during )?period (.+)$/, '$1 in period');
    if (task === 'brief')
      form = form.replace(
        /\b(briefing|summary) (?:on|of) how (?:the )?metric (?:moved|changed) for period$/,
        '$1 on metric for period',
      );
    if (!pair)
      form = form
        .replace(/\bfor for period\b/, 'for period')
        .replace(/^(which|what) month for period /, '$1 month in period ');
    if (!pattern.test(form)) continue;
    if (task === 'file' && !/\b(?:csv|download|spreadsheet|export)\b/.test(text)) continue;
    if ((task === 'high' || task === 'low') && /\bvolume\b/.test(text) && type !== 'volume') return;
    const plan = propose(wording);
    if (plan?.stands && plan.task === task) return plan;
  }
}
