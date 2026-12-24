import type { AskResponse, Context } from './contract.ts';
import { respond } from './respond/index.ts';
import { figure } from './respond/words.ts';
import { pairOf } from './intents/reconciliation/differ.ts';

// A comparison of category meanings is different from a comparison of counts.
// Only accept two recognised statuses and a definition/comparison phrase.
function rigCategories(text: string, ctx: Context): AskResponse | undefined {
  const ids: string[] = [];
  const remainder = text
    .toLowerCase()
    .replace(
      /\b(?:(active|moving|stacked|standby) rigs?|rigs? (?:on )?(standby|moving|stacked|active))\b/g,
      (_, before: string, after: string) => {
        ids.push('rigs-' + (before || after));
        return '#';
      },
    )
    .replace(/\b(?:an?|the|is|are|what|between|as|and|do|does)\b|[?.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    !/^(?:difference # #|# (?:same|different from|versus|vs|equivalent to) #|# # (?:same|different))$/.test(
      remainder,
    ) ||
    new Set(ids).size !== 2
  )
    return;
  const items = ids.flatMap((id) => {
    const view = ctx.measures.get(id);
    if (view?.measure.partOf !== 'rigs-total') return [];
    const term = ctx.data.glossary.find((t) => t.id === id.replace('rigs-', '') + '-rig');
    return [{ measure: view.measure, term }];
  });
  if (items.length !== 2) return;
  return respond(
    {
      kind: 'answer',
      title: 'NUPRC counts these rig categories separately',
      reading: 'How the rig categories differ.',
      query: {
        intent: 'glossary',
        operation: 'compare',
        measures: [],
        periods: [],
        entities: items.flatMap(({ term }) => (term ? ['term/' + term.id] : [])),
      },
      blocks: items.map(({ measure, term }) => ({
        type: 'text',
        label: measure.name,
        text: term?.definition ?? measure.description,
      })),
      cites: items.flatMap(
        ({ term, measure }) => term?.cites ?? measure.sources.map((source) => ({ source })),
      ),
      links: items.map(({ measure }) => ({ label: measure.name, to: 'catalogue/' + measure.id })),
    },
    { corrections: [], notUsed: [] },
    ctx,
  );
}

/**
 * Recover common ways of spelling out a quantity. The original interpreter still
 * has to resolve every place, month, unit and qualifier. Never rebuild a query
 * from the recognised nouns alone: it would lose e.g. "in Rivers" or "per well".
 */
export function refineQuantities(
  text: string,
  ctx: Context,
  base: AskResponse,
  ask: (q: string) => AskResponse,
): AskResponse | undefined {
  if (base.kind === 'denied' || base.query.intent === 'restricted') return;

  // Keep the reconciliation intent's qualifiers, links and monthly comparison.
  // The requested rate comes from the annual row, never a mean of the monthly series.
  if (
    (base.kind === 'not_covered' || base.query.intent === 'glossary') &&
    /\breconciled\b/i.test(text) &&
    /\b(?:average|mean)\b/i.test(text)
  ) {
    const units = /\bin (kb\/d|b\/d|bpd|barrels (?:per|a) day)\b/i;
    const bpd = /^b/i.test(units.exec(text)?.[1] ?? '');
    const a = ask(
      text.replace(units, '').replace(/\b(?:(?:annual|yearly) )?(?:average|mean)\b/i, 'figure'),
    );
    const { measures, periods, intent } = a.query;
    if (intent === 'reconciliation' && periods.length === 12 && measures.length === 1) {
      const year = periods[0]!.slice(0, 4);
      const view = ctx.measures.get(measures[0]!);
      const m = view?.measure;
      if (a.kind === 'not_covered') return a;
      const annual = m?.annual?.find((row) => row.year === Number(year));
      if (
        view &&
        a.kind === 'answer' &&
        m?.unit === 'kb/d' &&
        annual &&
        annual.cites.some((c) => a.citations.some((s) => s.id === c.source))
      ) {
        // Older reports contain only the yearly figure.
        const rate = pairOf(view, year, ctx)[1] ?? annual.value;
        const value = bpd ? Math.round(rate * 1000) : rate,
          unit = bpd ? 'b/d' : m.unit,
          digits = bpd ? 0 : 3;
        const label = m.name + ', reconciled annual average for ' + year;
        return {
          ...a,
          title: label + ': ' + figure(value, unit, digits),
          interpretation: label + '.',
          blocks: [{ type: 'stat', label, value, unit, digits }, ...a.blocks],
        };
      }
    }
  }

  if (base.kind === 'not_covered') {
    if (/\brigs?\b/i.test(text)) {
      const compared = rigCategories(text, ctx);
      if (compared) return compared;
    }
    if (
      base.query.measures.length &&
      /^(?:what|how much) will\b/i.test(text) &&
      /\bbe\b/i.test(text)
    ) {
      const future = ask(
        text
          .replace(/^(?:what|how much) will\b/i, 'forecast')
          .replace(/\bbe (?=in |for |next |this )/i, ''),
      );
      if (future.kind === 'not_covered' && future.query.topic === 'forecasts') return future;
    }
  }

  // A revision explains a change to a reported figure. It cannot explain why
  // the underlying quantity changed between the two months.
  if (
    base.kind === 'not_covered' &&
    base.query.operation === 'difference' &&
    base.blocks.some((b) => b.label === 'Revisions') &&
    base.blocks.some((b) => b.label === 'What happened')
  ) {
    return {
      ...base,
      title: base.title.replace(
        'This site has no reason for it',
        'The cause of the month-to-month change is unknown',
      ),
      blocks: base.blocks.map((b) =>
        b.label === 'Why' && b.type === 'text'
          ? {
              ...b,
              text: 'Revisions do not establish what caused a change between months.',
            }
          : b,
      ),
    };
  }

  // "Total supply in tonnes per day" asks for all components of a rate.
  // A whole month's tonnage would answer another question.
  const dailyUnit =
    /\b(?:[a-z]+\/d|(?:feet|barrels?|litres?|tonnes?|mmscf|bscf) (?:per|a) day)\b/i.test(text);
  const total =
    /\btotal (?=(?:[\w-]+ ){1,3}(?:supply|production|output|consumption|imports|exports)\b)/i;
  const totalRate = dailyUnit && total.test(text);
  // An explicit request for the first value is only fulfilled when a revision
  // note documents it. Keep the first and revised figures in the same reply.
  const firstValue =
    /,? (?:and|versus|vs) (?:what (?:is|was) )?(?:its|the) (?:original|first|earlier) (?:figure|amount|value|number)[?.! ]*$/i;
  const revision = /\b(?:revised|updated|corrected)\b/i.test(text) && firstValue.test(text);
  const courtesy = /^give (?:me |us )?/i;
  const give =
    base.query.intent === 'series' &&
    courtesy.test(text) &&
    base.blocks.some(
      (b) => b.label === 'Not understood' && b.type === 'text' && /^"Give"\./i.test(b.text),
    );
  if (
    base.kind !== 'not_covered' &&
    !(base.kind === 'answer' && (give || revision || (totalRate && base.query.operation === 'sum')))
  )
    return;
  // A named publisher is a constraint. The re-read must cite that publisher
  // for the same commodity and retain the requested price denominator.
  const publisher = /\b(?:the )?(?:cbn|central bank of nigeria)\b/i;
  const namedPrice =
    publisher.test(text) && /\bprice\b/i.test(text) && /\bbonny light\b/i.test(text);
  let q = text
    .replace(/\b(stock|stocks|stock cover) (?:did|do) (?:we|nigeria) have\b/i, '$1')
    .replace(
      /\bcrude(?: oil)? (?:was |is )?(?:supplied|delivered|sent) to (?:nigerian |domestic )?refineries\b/i,
      'crude received by refineries',
    )
    .replace(/\b(supply|production|consumption|output|import|export) rates?\b/gi, '$1')
    .replace(/\bpercentage terms\b/i, 'percent')
    .replace(/\b(?:for|in|over) the whole of\b/i, 'in total in')
    .replace(/\b((?:last|latest|past) (?:[a-z]+|\d+)) published months\b/i, '$1 months')
    .replace(/\bits monthly table\b/i, 'the monthly table')
    .replace(
      /\b(?:of|of the) (?:(?:total )?rig (?:count|fleet)|(?:total |all )rigs) (?:was|were|are|is) (?:on )?(active|moving|stacked|standby)\b(?! rigs)/i,
      'of total rigs were $1 rigs',
    )
    .replace(
      /\b(pms|ago|petrol|diesel|lpg|cooking gas) (and|with|versus|vs) (pms|ago|petrol|diesel|lpg|cooking gas) (imports|consumption|supply|stock)\b/i,
      '$1 $4 $2 $3 $4',
    )
    .replace(
      /\bgas (?:(?:was |is )?(?:supplied|delivered)|went|supply) to (?=power|industr|gas[- ]based industr|commercial)/gi,
      'gas to ',
    )
    .replace(
      /\b(gas to (?:power(?: plants)?|industry|gas[- ]based industries|commercial users)) and (?:how much )?(?:went to )?(?=power|industr|gas[- ]based industr|commercial)/gi,
      '$1 and gas to ',
    );
  if (namedPrice)
    q = q
      .replace(publisher, '')
      .replace(/\s+/g, ' ')
      .replace(/\bprice did (?:report|publish|quote|give|list)\b/i, 'was the price')
      .replace(
        /\bprice (?:per|a) barrel (?:of|for) (bonny light(?: crude(?: oil)?)?)\b/i,
        'price of $1 per barrel',
      );
  // A count is a snapshot. "Total number" can ask for one reported
  // snapshot, but must never lead to summing the same rigs across months.
  const onlyMeasure = base.query.measures.length === 1 && ctx.measures.get(base.query.measures[0]!);
  // Resolve the wording only for an identified series. A recorded zero is
  // a real observation; missing months still pass through the normal checks.
  if (onlyMeasure && onlyMeasure.measure.quantity === 'days')
    q = q.replace(/\bstock cover\b/i, 'stock');
  if (onlyMeasure && onlyMeasure.measure.id.endsWith('-imports'))
    q = q.replace(/\bimports (?:recorded|reported)\b/i, 'imports');
  if (
    base.query.operation === 'sum' &&
    base.query.periods.length === 1 &&
    onlyMeasure &&
    onlyMeasure.measure.quantity === 'count'
  ) {
    q = q.replace(/\btotal (number|count) of\b/i, '$1 of');
  }
  // A bare crude rate may be a price. An explicit condensate exclusion
  // distinguishes the production series, provided no price is requested.
  if (!/[₦$€£]|\b(?:price|cost|value|naira|usd|ngn|dollars?|worth|per barrel)\b/i.test(text))
    q = q.replace(
      /\b(crude(?: oil)?) rate (?=(?:without|excluding|excluding the|excl\.?) condensates?\b)/i,
      '$1 production ',
    );
  // Retain the explicit unit. "Daily" on its own still carries meaning,
  // especially for a request in monthly volumes or for individual days.
  if (dailyUnit)
    q = q.replace(
      /\bdaily (?=(?:(?:gross|domestic|associated|non[- ]?associated|natural) )?gas (?:to|production|output|sales|flaring|flared|supply|exports?|utilisation)\b)/i,
      '',
    );
  if (dailyUnit) q = q.replace(/\baverage daily\b/i, 'average');
  if (totalRate) q = q.replace(total, '');
  if (revision) q = q.replace(firstValue, '?');
  if (give) q = q.replace(courtesy, '');
  const revisedRate = /\b(revised|original|updated|corrected) daily\b/i;
  if (revisedRate.test(q)) q = q.replace(revisedRate, '$1');
  if (q === text) return;

  const result = ask(q);
  const { measures, intent } = result.query;
  if (
    result.kind !== 'answer' ||
    (intent !== 'series' && intent !== 'reconciliation') ||
    !measures.length ||
    !result.citations.length ||
    measures.some((id) => !ctx.measures.has(id))
  )
    return;
  if (
    revision &&
    !result.blocks.some(
      (b) => b.type === 'text' && b.label === 'Revisions' && /first published as/i.test(b.text),
    )
  )
    return;
  if (
    namedPrice &&
    (measures.length !== 1 ||
      measures[0] !== 'price-crude' ||
      !result.citations.some((c) =>
        ctx.data.sources.some((s) => s.id === c.id && s.publisherId === 'cbn'),
      ))
  )
    return;
  if (result.blocks.some((b) => b.label === 'Not answered here')) return;
  if (
    revisedRate.test(text) &&
    measures.some((id) => ctx.measures.get(id)?.measure.quantity !== 'rate')
  )
    return;
  if (totalRate && result.query.operation === 'sum') return;
  return result;
}
