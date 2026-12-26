// Publication and measurement constraints for an explicitly requested latest
// observation. The caller binds a complete noun phrase, never just the word gas.
import type { AskResponse, Context } from './contract.ts';
import { respond } from './respond/index.ts';
import { noQuery, noReading, prose } from './respond/blocks.ts';
type Ask = (s: string) => AskResponse;
export interface BoundMeasure {
  ids: string[];
  text: string;
  labels: string[];
}
export function lastReport(input: string, bound: BoundMeasure, ctx: Context, ask: Ask) {
  if (
    bound.ids.length !== 1 ||
    !/\b(latest|newest|most recent|last available|last published)\b/.test(input)
  )
    return;
  const view = ctx.measures.get(bound.ids[0]!);
  if (!view?.latest || view.latest > ctx.now.slice(0, 7)) return;
  const m = view.measure;
  // Unqualified 'including condensate' and similar fragments need their
  // production noun. A price or reserve is a different series.
  if (
    !/\b(?:production|output|supply|sales|use|gas|flar\w*|deliver\w*|exports|stock|price|consumption|imports|rigs|receipts|shrinkage|utili\w+|commercial|industry|supplied)\b/.test(
      bound.labels[0]!,
    )
  )
    return;
  let clause = bound.text
    .replace(/^(?:please |kindly )?(?:(?:can|would|could) you )?/, '')
    .replace(
      /(?: (?:you (?:can show me|have|have on file|can find)|available|on record|you can give me|please|for me))$/,
      '',
    );
  const owner = /\b(nmdpra|nuprc|cbn)\b/.exec(clause)?.[1];
  const sheet = /\bfact ?sheet\b/.test(clause);
  if (
    (owner && !m.sources[0]?.startsWith(owner + '-')) ||
    (sheet && !m.sources[0]?.startsWith('nmdpra-'))
  )
    return;
  clause = clause
    .replace(/\b(?:newest|most recent|last available|last published)\b/, 'latest')
    .replace(/^(?:according to |from )?(?:the )?(?:nmdpra|nuprc|cbn) /, '')
    .replace(/ (?:according to|from|reported by|published by) (?:the )?(?:nmdpra|nuprc|cbn)$/, '')
    .replace(
      /^(?:what (?:does|did) |in )(?:the )?latest (?:nmdpra |nuprc |cbn )?(?:monthly )?(?:fact ?sheet|report|table|data) (?:give|record|show|list|report) (?:for|as) /,
      'latest ',
    )
    .replace(/\blatest (?:nmdpra|nuprc|cbn) (?=metric\b)/, 'latest ');
  const daily = /\b(?:daily|per day)\b/.test(clause);
  const whole = /\btotal\b/.test(input);
  if (whole && m.quantity !== 'volume' && m.unit !== 'Bscf/d') return;
  if (daily && m.quantity !== 'rate') return;
  if (
    !/^(?:(?:what (?:is|was|were|are)|show(?: me)?|give me|find(?: me)?|tell me|i need|can i (?:get|have|see)|pull) )?(?:the )?latest (?:published |monthly |reported |recorded )?(?:daily )?(?:(?:rate|number|figures?|data|reading|value|update|volume) (?:for|on|of) )?(?:the )?(?:total )?metric(?: figure| rate| number| value| data| per day)?$/.test(
      clause,
    )
  )
    return;
  if (/\brate\b/.test(clause) && m.quantity !== 'rate' && m.quantity !== 'share') return;
  if (/\bvolume\b/.test(clause) && m.quantity !== 'volume' && !(whole && m.unit === 'Bscf/d'))
    return;
  const total = whole && m.unit === 'Bscf/d';
  const a = ask(
    total
      ? 'What was the total ' + m.name + ' in ' + view.latest + '?'
      : 'What is the latest ' + m.name + '?',
  );
  if (
    a.kind !== 'answer' ||
    a.query.intent !== 'series' ||
    a.query.operation !== (total ? 'point' : 'latest') ||
    a.query.periods.join() !== view.latest ||
    a.query.measures.join() !== m.id ||
    !a.citations.some((c) => m.sources.includes(c.id)) ||
    !a.blocks.some((b) => b.type === 'stat' && b.period === view.latest)
  )
    return;
  if (total && !a.blocks.some((b) => b.type === 'calc' && b.unit === 'Bscf')) return;
  return a;
}

// Gas volume, sales value and unit price are three different dimensions.
export function reportingGap(q: string, ctx: Context) {
  if (
    !/\bgas\b/.test(q) ||
    /\b(?:mdgif|infrastructure fund|levy|price of crude|bonny light|lpg|cooking gas|butane|petrol|diesel|capital|business)\b/.test(
      q,
    )
  )
    return;
  const revenue =
    /\b(?:revenue|earnings|earn(?:ed)?|income|proceeds|naira|dollars?|monetary value|sales value|cash value|export value)\b/.test(
      q,
    ) && /\b(?:exports?|exported|sold|sales)\b/.test(q);
  const price =
    /\b(?:natural gas|wholesale gas|pipeline gas)\b/.test(q) &&
    /\b(?:price|prices|tariff|cost per|sell for)\b/.test(q);
  if (!revenue && !price) return;
  const id = price
    ? 'gas-supply'
    : /\b(?:domestic|local|locally)\b/.test(q)
      ? 'domestic'
      : 'gas-exports';
  const m = ctx.measures.get(id)?.measure;
  if (!m || !m.sources.length || !['MMSCF', 'Bscf/d'].includes(m.unit)) return;
  const title = price
    ? 'The pilot has no natural gas price series'
    : 'Gas sales volumes do not establish revenue';
  return respond(
    {
      kind: 'not_covered',
      title,
      query: noQuery,
      reading: title + '.',
      blocks: [
        prose(
          'Evidence limit',
          m.name +
            ' is recorded in ' +
            m.unit +
            '. ' +
            (price
              ? 'The public supply table has no matching price.'
              : 'A matching sales price, product mix and contract terms would be needed to calculate receipts.'),
        ),
      ],
      cites: m.sources.map((source) => ({ source })),
      links: [{ label: 'What the series covers', to: 'catalogue/' + id }],
    },
    noReading,
    ctx,
  );
}
