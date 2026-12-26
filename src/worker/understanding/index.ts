// Interpret a bounded request after the exact path. Missing source rows,
// access decisions and unresolved ambiguities cannot turn into facts.
import { tableLookup } from '../../assistant/table-lookup.ts';
import { measurement } from '../../assistant/measurement.ts';
import { reportingGap } from '../../assistant/reported.ts';
import { interpretation } from '../../assistant/meaning.ts';
import { publication } from '../../assistant/publication.ts';
import { privacyRequest, ambiguity } from '../../assistant/request-scope.ts';
import { toAsk } from '../../assistant/account/refuse.ts';
import { answer as exact, type AnswerOptions } from '../../assistant/index.ts';
import { contextFor } from '../../assistant/pipeline.ts';
import type { AskResponse } from '../../assistant/contract.ts';
import { prose } from '../../assistant/respond/blocks.ts';
import { askedInText } from '../../shared/asking.ts';
import type { SiteData } from '../../shared/types.ts';
import { detailGap, gasExplanation } from './gas.ts';
import { clarify } from './clarify.ts';
import { isOffer, type Found, type Offer } from './plan.ts';
import { business, facility, glossary, interview, regulator } from './records.ts';
import { licenceChoice, scope, unresolvedPeriod } from './scope.ts';
import { bindMeasure, series, latestReading, domesticComparison } from './series.ts';
import { cleanQuestion, dates } from './slots.ts';
import { leftOver } from './usage.ts';

/** The page finds a question in a text by these signs. One that it would cut short is not offered. */
const whole = new RegExp(`^${askedInText.source}$`, 'u');

/**
 * The refusal of the exact path, with the request that the model read as a question to ask. It
 * stands first, in the place of the example that the exact path ends a refusal with. Nothing else
 * changes: the reply stays a refusal, says which words stood in the way, and has no figure. The
 * page shows a question after a colon as a button, and pressing it asks the exact path.
 */
function withOffer(base: AskResponse, { offer }: Offer): AskResponse {
  if (base.kind !== 'not_covered' || !whole.test(offer)) return base;
  return {
    ...base,
    blocks: [
      prose(toAsk, `Did you mean: ${offer}`),
      ...base.blocks.filter(({ label }) => label !== toAsk),
    ],
  };
}

export function answer(data: SiteData, question: string, options: AnswerOptions): AskResponse {
  const base = exact(data, question, options);
  if (base.kind === 'denied' || base.query.intent === 'restricted') return base;
  // The exact reader already caught and reported this failure. Reopening a broken
  // dataset here would throw a second time and bypass its safe response.
  if (base.title === 'That question could not be answered') return base;
  try {
    const ctx = contextFor(data, options.now, options.role);
    const ask = (s: string) => exact(data, s, options);
    const scoped = privacyRequest(question, ctx) ?? scope(question, base, ctx, ask);
    if (scoped) return scoped;
    const edition = publication(question, base, ctx, ask);
    if (edition) return edition;
    const wording = cleanQuestion(
      question.replace(/\bi[’']m\b/gi, 'i am').replace(/^(what|who|how|where)[’']s /i, '$1 is '),
    );
    if (wording && !/\b(?!(?:nigeria|nuprc|bank|what)[’']s\b)[a-z]+[’']s\b/i.test(question)) {
      const cell = tableLookup(wording, ctx);
      if (cell) return cell;
    }
    const ambiguousText =
      wording ??
      cleanQuestion(
        question
          .replace(/^(what|who|how|where)[’']s /i, '$1 is ')
          .replace(/[.?!]\s+(?=(?:which form|who (?:owns|operates|runs)|what form)\b)/i, ' ')
          .replace(
            /[.?!]\s+i (?:do not|don[’']t) (?:know|have|remember) (?:its|the) name(?: here)?[.!?]?$/i,
            '',
          ),
      );
    const choice = ambiguousText && ambiguity(ambiguousText, ctx, ask);
    if (choice) return choice;
    if (base.kind === 'clarify' || base.kind === 'help') return base;
    if (
      (base.kind === 'not_covered' && !base.coverage && !base.query.topic) ||
      (base.query.intent === 'series' &&
        base.query.measures.length === 2 &&
        base.query.measures.includes('gas-supply') &&
        /\b(?:commercial|industrial|power) gas (?:supply|deliveries)\b/i.test(question)) ||
      (base.query.intent === 'series' &&
        /\b(?:chart|plot|graph|csv|spreadsheet)\b/i.test(question) &&
        !base.links.some((l) => l.href.startsWith('/api/series.csv?')))
    ) {
      const input =
        wording ??
        cleanQuestion(
          question
            .replace(
              /[.?!]\s+(?=(?:(?:what|how)[’']s|what |how |in |give |use |show |express |can )\b)/i,
              ' ',
            )
            .replace(/\bwhat[’']s\b/gi, 'what is'),
        ) ??
        cleanQuestion(
          question.replace(/ and (?:the |its )?(?:reporting )?period[.?!]?$/i, ' and its month'),
        ) ??
        cleanQuestion(
          question.replace(
            /[.?!]\s+(?:include|give me|show me) (?:the )?(?:month and )?(mmscf|bscf\/d|kb\/d)[.?!]?$/i,
            ' in $1',
          ),
        );
      if (
        input &&
        !/\b(?!(?:nigeria|nuprc|nmdpra|cbn|what|who|how|where)[’']s\b)[a-z]+[’']s\b/i.test(question)
      ) {
        const result = measurement(input, ctx, ask, {
          dates,
          bind: (text) => bindMeasure(text, ctx).found,
          audit: (id, label) => {
            const left = leftOver(question, ctx);
            return {
              times: left.times,
              conflict:
                (left.asksPrice && id !== 'price-crude') ||
                left.readsAnother(id, label) ||
                label.split(' ').some((w) => left.figure(id)(w)?.owns),
            };
          },
        });
        if (result) return result;
      }
    }
    if (wording) {
      if (base.kind === 'not_covered') {
        const gap = reportingGap(wording, ctx);
        if (gap) return gap;
        const pair = domesticComparison(wording, ctx, ask);
        if (pair) return pair;
      }
      if (
        (base.kind === 'not_covered' ||
          base.query.intent === 'content' ||
          base.query.intent === 'glossary') &&
        /\b(?:latest|newest|most recent|last available|last published)\b/.test(wording)
      ) {
        const recent = latestReading(wording, ctx, ask);
        if (recent) return recent;
      }
    }
    const semantic = interpretation(question, base, ctx, ask);
    if (semantic) return semantic;
    if (
      (base.kind === 'not_covered' || base.query.intent === 'glossary') &&
      !base.coverage &&
      !base.query.periods.length
    ) {
      const definition = cleanQuestion(question);
      const explanation = definition && gasExplanation(definition, ask);
      if (explanation) return explanation;
    }
    // Keep a month that qualifies a report from becoming "from then until now".
    const reportClause = cleanQuestion(
      question.replace(
        /[.?] (?:what (?:figure|volume|quantity) (?:was|is) (?:listed|shown|reported)|how much was (?:it|that))[.?]?$/i,
        '',
      ),
    );
    const specific = reportClause && dates(reportClause);
    if (
      specific &&
      specific.periods.length === 1 &&
      /^(?:i (?:need|want)|give me|show me|what was) (?:the )?(?:gas )?field use(?: only)? (?:in|from|for) (?:the )?period (?:gas|natural gas) (?:figures|report|table|data)$/.test(
        specific.text,
      )
    ) {
      const result = ask('What was field use of gas in ' + specific.periods[0] + '?');
      if (
        result.kind === 'answer' &&
        result.query.measures.join() === 'gas-field-use' &&
        result.query.periods.join() === specific.periods[0] &&
        result.citations.length
      )
        return result;
    }
    const demand = cleanQuestion(
      question.replace(/\.\s+(?=how (?:can|do|should) (?:we|i) )/i, ' '),
    );
    if (demand) {
      const haul =
        /^(?:before (?:i|we) (?:buy|lease|hire) (?:a )?(?:tanker|truck) for (?:fuel|petroleum|product) haulage )?how (?:do|can|should) (?:i|we) (?:check|test|validate|assess) (?:if there is enough business|(?:customer )?demand)(?: for (?:fuel|petroleum|product) haulage)?$/.test(
          demand,
        ) && demand.includes('haulage');
      const software =
        /^(?:our team is|we are|i am) (?:building|developing) gas logistics software how (?:do|can|should) (?:i|we) (?:test|check|validate) (?:demand|whether distributors need it)(?: before (?:we|i) start coding)?$/.test(
          demand,
        );
      if (haul || software) {
        const name = haul ? 'fuel haulage' : 'gas logistics software';
        const a = ask('How do I validate demand for ' + name + '?');
        if (
          a.kind === 'answer' &&
          a.query.entities.includes(
            haul ? 'route/petroleum-haulage' : 'route/gas-logistics-software',
          ) &&
          a.citations.length &&
          /validate demand/i.test(a.title)
        )
          return a;
      }
    }
    const questionBack = licenceChoice(question, ctx, ask) ?? clarify(question, base, ctx, ask);
    if (questionBack) return questionBack;
    // Only framing with no operator, state, source or numerical constraint can
    // be removed. The scope and date reader always sees the original question.
    const framed = question
      .replace(
        /^(?:take out|exclude|leave out) condensate[.,] what was (?:nigeria[’']s |the )?crude (?:oil )?production (?:per day|daily) in ([a-z]+ \d{4})\??$/i,
        'What was crude production excluding condensate in $1?',
      )
      .replace(
        /^(?:trying to (?:check|verify)|i am checking) ([a-z]+ \d{4})\. what was (?:the )?(.+?) (?:figure|rate) then\??$/i,
        'What was $2 in $1?',
      )
      .replace(/([a-z]+ \d{4})[,.?] (?:how much was it|how many|what figure is listed)\??$/i, '$1')
      .replace(
        /^(?:for|in) (?:the )?([a-z]+ \d{4}) (?:national |monthly )?(?:figures|numbers|reports?)[, ]+/i,
        'In $1 ',
      )

      .replace(
        /^i(?: am|['’]m) (?:checking|looking at) (.+?)\. what (?:was|is) the (?:volume|figure|value) for the month( in [a-z/ ]+)?\??$/i,
        'What was $1$2',
      )
      .replace(
        /[?.,] (?:give (?:me )?the (?:rate|figure|month) too|what should i enter|i need the month too)[.!?]?$/i,
        '',
      )
      .replace(
        /^(?:i(?: am|['’]m) costing (?:an? )?(?:petroleum |fuel )?haulage start[ -]?up[.,] )/i,
        '',
      )
      .replace(/\bproducers[’'] own operations\b/i, 'producers own operations');
    const q = cleanQuestion(framed);
    const incomplete = cleanQuestion(
      question.replace(/[.?] i (?:do not|don['’]t) remember which month (?:we|i) used[.!]?$/i, ''),
    );
    if (
      incomplete &&
      /\b(?:than|compare)\b/.test(incomplete) &&
      (!/\d/.test(incomplete) || /\b(?:earlier|other|previous)\b/.test(incomplete))
    ) {
      const choice = unresolvedPeriod(incomplete, ctx, ask, base);
      if (choice) return choice;
    }
    if (!q) return base;
    if (
      /^(?:what (?:is|was) (?:the )?|how much is (?:the )?)(?:scheduled |official )?(?:charge|fee|cost) (?:to calibrate|for calibrating) (?:a |one )?(?:fuel |petroleum )?(?:truck|tanker)$/.test(
        q,
      )
    ) {
      const fee = ask('What is the licence fee for calibrating a petroleum truck?');
      if (
        fee.kind === 'answer' &&
        fee.citations.some((c) => c.id === 'nmdpra-fees-regulations-2024') &&
        /calibrat.+truck/i.test(fee.title)
      )
        return fee;
    }
    if (base.kind === 'not_covered' && !base.coverage && !base.query.topic) {
      const missing = detailGap(q, ctx);
      if (missing) return missing;
    }
    // A regulator's published figure is different from its reuse policy.
    // Only a complete, single-month reporting clause can resolve that overlap.
    if (
      base.kind === 'answer' &&
      base.query.intent === 'meta' &&
      /\b(?:nuprc|nmdpra|cbn|published)\b/.test(q) &&
      /\b(?:gas|oil|condensate|petrol|diesel|rigs)\b/.test(q)
    ) {
      const point = series(q, ctx, ask, leftOver(question, ctx));
      if (
        point &&
        !isOffer(point) &&
        (point.kind === 'answer' || point.kind === 'not_covered') &&
        point.query.operation === 'point' &&
        point.citations.length
      )
        return point;
    }
    if (!/[’']s\b/i.test(question) && !base.coverage && !base.query.periods.length) {
      if ((base.kind === 'not_covered' || base.query.intent === 'route') && /\bbefore\b/.test(q)) {
        const r = interview(q, ctx, ask, base);
        if (r) return r;
      }
      if (
        base.query.intent === 'glossary' &&
        base.query.entities.length === 1 &&
        /\b(?:apart|distinguishes)\b/.test(q)
      ) {
        const both = glossary(q, ctx, ask, leftOver(question, ctx));
        if (
          both &&
          !isOffer(both) &&
          both.query.operation === 'compare' &&
          both.query.entities.includes(base.query.entities[0]!)
        )
          return both;
      }
    }
    if (
      base.kind === 'answer' &&
      base.query.intent === 'route' &&
      /\b(?:working capital|operating cash|initial investment|startup capital)\b/.test(q) &&
      !/[’']s\b/i.test(question)
    ) {
      const budget = business(q, ctx, ask, leftOver(question, ctx));
      if (
        budget &&
        !isOffer(budget) &&
        budget.query.operation === 'range' &&
        budget.query.entities.length === 1 &&
        base.query.entities.includes(budget.query.entities[0]!)
      )
        return budget;
    }
    if (
      base.query.operation === 'list' &&
      base.query.periods.length === 1 &&
      /\b(?:number|figure|value) (?:was|is) (?:reported|published|listed|recorded|shown)\b/.test(q)
    ) {
      const point = series(q, ctx, ask, leftOver(question, ctx));
      if (
        point &&
        !isOffer(point) &&
        point.query.operation === 'point' &&
        point.query.measures.join() === base.query.measures.join() &&
        point.query.periods.join() === base.query.periods.join()
      )
        return point;
    }
    const retail = /\b(?:litre|liter) of (diesel|petrol|pms|ago) retail for\b/.exec(q);
    if (base.kind === 'not_covered' && retail && !base.query.topic && !base.coverage) {
      const missing = ask('What is the retail price of ' + retail[1] + '?');
      if (missing.kind === 'not_covered' && missing.query.topic === 'fuel-prices') return missing;
    }
    // A note on a blank sheet may answer "why". For "is it zero?" show the actual
    // missing row with its own note, never a substituted value.
    if (base.query.intent === 'meta' && /\b(?:zero|nil)\b/.test(q)) {
      const missing = series(q, ctx, ask, leftOver(question, ctx));
      if (
        missing &&
        !isOffer(missing) &&
        missing.kind === 'not_covered' &&
        missing.query.operation === 'point'
      )
        return missing;
    }
    const issuer =
      base.kind === 'answer' && base.query.entities.includes('guide/pia-service-permits');
    const output =
      base.kind === 'answer' &&
      base.query.intent === 'series' &&
      base.query.measures.length === 1 &&
      /\b(graph|plot|chart|briefing|brief|csv|spreadsheet|download|export)\b/i.test(question) &&
      !base.links.some((l) => l.href.startsWith('/api/series.csv?'));
    if (!issuer && !output && base.kind !== 'not_covered') return base;
    if (!output && (base.coverage || base.query.periods.length || base.query.intent === 'series'))
      return base;

    // The words that a proposed reading would leave out. Each route checks how they stand.
    const left = leftOver(question, ctx);
    // A request whose words could not be confirmed is a question back, and only after a refusal.
    const settle = (found: Found): AskResponse =>
      isOffer(found) ? withOffer(base, found) : (found ?? base);
    if (base.query.topic) {
      if (base.query.topic === 'funding' && /^for (?:an |the )?investor update i need /.test(q)) {
        const r = series(q, ctx, ask, left);
        if (
          r &&
          !isOffer(r) &&
          r.kind === 'answer' &&
          r.query.operation === 'point' &&
          r.citations.length
        )
          return r;
      }
      if (
        base.query.topic === 'forecasts' &&
        /\bgas going to\b/.test(q) &&
        !/\b(?:future|predict|will|expect|would|forecast)\b/.test(q)
      ) {
        const past = series(q, ctx, ask, left);
        if (
          past &&
          !isOffer(past) &&
          past.kind === 'answer' &&
          past.query.operation === 'point' &&
          past.citations.length
        )
          return past;
      }
      // A definition or a design rating is not a request for real-time activity
      // or an estimate of reserves. Only accept a complete, sourced record answer.
      if (
        base.query.topic === 'reserves' &&
        /\b(?:apart|distinguishes|difference|differ)\b/.test(q)
      ) {
        const pair = glossary(q, ctx, ask, left);
        if (pair && !isOffer(pair) && pair.query.operation === 'compare') return pair;
      }
      if (
        base.query.topic === 'asset-activity' &&
        /\b(?:designed|meant|built|rated) to (?:carry|process|handle|transport)\b/.test(q)
      ) {
        const record = facility(q, ctx, ask, left);
        if (record && !isOffer(record) && record.kind === 'answer' && record.citations.length)
          return record;
      }
      if (
        base.query.topic === 'undefined-term' &&
        /\b(?:distinction|difference|abbreviation|acronym|gas (?:reporting|data|reports|tables))\b/.test(
          q,
        )
      ) {
        const terms = glossary(q, ctx, ask, left);
        if (
          terms &&
          !isOffer(terms) &&
          terms.kind === 'answer' &&
          terms.citations.length &&
          terms.query.intent === 'glossary'
        )
          return terms;
      }
      if (base.query.topic === 'undefined-term' && /\bcapacity\b/.test(q)) {
        const record = facility(q, ctx, ask, left);
        if (
          record &&
          !isOffer(record) &&
          record.kind === 'answer' &&
          record.citations.length &&
          record.blocks.some(
            (b) => b.type === 'stat' && (b.label === 'Capacity' || b.label === 'Planned capacity'),
          )
        )
          return record;
      }
      if (base.query.topic === 'demand')
        return settle(business(q, ctx, ask, left, base.query.topic));
      if (base.query.topic === 'undefined-term' && q.includes('fee'))
        return settle(regulator(q, ctx, ask, left));
      if (
        base.query.topic === 'asset-activity' &&
        /\b(products?|liquids?)\b/.test(q) &&
        /\b(through|handle|handles)\b/.test(q)
      )
        return settle(facility(q, ctx, ask, left));
      return base;
    }
    if (issuer) return settle(regulator(q, ctx, ask, left));
    if (output) {
      const r = series(q, ctx, ask, left);
      return r &&
        !isOffer(r) &&
        r.kind === 'answer' &&
        r.query.measures[0] === base.query.measures[0] &&
        r.links.some((l) => l.href.startsWith('/api/series.csv?'))
        ? r
        : base;
    }
    // The reply of a later route goes before a question that an earlier one could only offer.
    let offer: Found;
    for (const route of [series, regulator, facility, business, glossary]) {
      const found = route(q, ctx, ask, left);
      if (!isOffer(found)) {
        if (found) return found;
      } else offer ??= found;
    }
    return settle(offer);
  } catch (error) {
    if (!options.onError) throw error;
    options.onError(error);
    return base;
  }
}
