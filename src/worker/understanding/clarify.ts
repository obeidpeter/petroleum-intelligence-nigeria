// Ask about unresolved dimensions before a broad lookup can silently choose a default.
// This module can clarify or deny. It never makes a numerical answer.
import type { AskResponse, Context, Option } from '../../assistant/contract.ts';
import { noQuery, prose } from '../../assistant/respond/blocks.ts';
import { respond } from '../../assistant/respond/index.ts';
import { formatPeriod, monthNames } from '../../shared/periods.ts';
import { cleanQuestion, dates, sentence } from './slots.ts';

type Ask = (s: string) => AskResponse;

function choose(title: string, reading: string, options: Option[], ctx: Context) {
  if (options.length < 2) return;
  return respond(
    { kind: 'clarify', title, reading, query: noQuery, options },
    { corrections: [], notUsed: [] },
    ctx,
  );
}

export function clarify(
  question: string,
  base: AskResponse,
  ctx: Context,
  ask: Ask,
): AskResponse | undefined {
  if (
    ctx.role === 'public' &&
    /\b(?:restricted|private|confidential|reviewer[ -]only)\s+(?:test\s+|ministry\s+)?(?:data|records?|fixtures?|files?|rows?|dataset)\b/i.test(
      question,
    )
  ) {
    const denial = ask('Show the restricted test record');
    if (denial.kind === 'denied') return denial;
  }
  // A second sentence may ask which figure to use. Accept only that explicit continuation.
  const q = cleanQuestion(
    sentence(question)
      .replace(
        /^(?:(?:can|could|would) you |please )?(?:look up|check|pull|confirm|find|show) (?:me )?(?:the )?(?=(?:natural )?gas\b)/i,
        'i need ',
      )
      .replace(/ for me$/i, '')
      .replace(/^i(?: am|['’]m) looking at gas\b/i, 'i need gas')
      .replace(/\.\s+(?=(?:what|which|how) )/i, ' '),
  );
  if (!q || /\b(?:instead|but|except)\b/.test(q)) return;
  if (
    /^(?:i (?:need|want) a (?:service )?permit )?how much (?:do i pay|will it cost|is (?:a|the) (?:service )?permit)(?: in total)?$/.test(
      q,
    ) &&
    q.includes('permit')
  ) {
    const reply = ask('How much is a service permit?');
    if (reply.kind === 'clarify') return reply;
  }
  // "for Total" names an operator even if the numeric parser has read
  // the company name as a calculation. Never attach a national result.
  if (
    /\b(?:for|by|from) total(?:energies)?$|\btotal(?:energies)?[’']s\b/i.test(sentence(question)) &&
    /\bgas\b/.test(q) &&
    base.kind === 'answer' &&
    base.query.intent === 'series' &&
    !base.query.topic
  ) {
    return respond(
      {
        kind: 'not_covered',
        title: 'The gas figures cover Nigeria as a whole',
        reading: 'You asked about an individual company.',
        blocks: [
          prose(
            'Why no company figure is shown',
            'The published series cannot isolate production, sales or deliveries for an individual company.',
          ),
        ],
        query: noQuery,
      },
      { corrections: [], notUsed: [] },
      ctx,
    );
  }
  const mon = dates(q);
  if (
    mon &&
    mon.periods.length === 1 &&
    /^(?:what (?:did we have in stock|was in stock|were (?:our |the )?stocks)|how much (?:was in stock|did we have in stock)|(?:our )?stock(?: cover)?) (?:for|in|during) period$/.test(
      mon.text,
    )
  ) {
    const when = formatPeriod(mon.periods[0]!);
    const options = ['petrol', 'diesel', 'jet fuel'].flatMap((label) => {
      const question = 'What was the ' + label + ' stock cover in ' + when + '?';
      const r = ask(question);
      return r.kind === 'answer' &&
        r.query.measures[0]?.endsWith('stock-days') &&
        r.query.periods.join() === mon.periods[0] &&
        r.citations.length
        ? [{ label, question }]
        : [];
    });
    return choose(
      'Which fuel did you mean?',
      'For ' + when + ' you can check days of stock cover by product.',
      options,
      ctx,
    );
  }
  const omitted =
    /^(.+?) (?:for|in|during) ([a-z]+)(?: please)? (?:i forgot (?:to put )?the year(?: in my notes)?|i am missing the year|year unknown|which year)$/i.exec(
      q,
    );
  if (omitted) {
    const term = omitted[1]!,
      month = omitted[2]!;
    if (monthNames.some((m) => m.toLowerCase() === month)) {
      const options = Array.from({ length: 5 }, (_, i) =>
        String(Number(ctx.now.slice(0, 4)) - i),
      ).flatMap((label) => {
        const question = 'What was ' + term + ' in ' + month + ' ' + label + '?';
        const r = ask(question);
        return r.kind === 'answer' &&
          r.query.intent === 'series' &&
          r.query.operation === 'point' &&
          r.query.periods.length === 1 &&
          r.query.periods[0]?.startsWith(label) &&
          r.citations.length
          ? [{ label, question }]
          : [];
      });
      return choose(
        'Which year should I use?',
        'The month occurs in several years of published data.',
        options,
        ctx,
      );
    }
  }
  if (/\bgas\b/.test(q)) {
    const time = dates(q);
    if (
      time &&
      !time.span &&
      time.periods.length === 1 &&
      /^(?:(?:i (?:want|need) to (?:check|see)|show me|give me|i need|how much|what (?:was|is)) )?(?:the )?(?:gas|natural gas)(?: (?:number|figure|data|figures))? (?:for|in|during) period(?: (?:which|what) (?:number|figure|measure) (?:should|do) i use)?$/.test(
        time.text,
      )
    ) {
      const period = time.periods[0]!;
      const options = ['gas', 'domestic', 'gas-flared', 'gas-exports'].flatMap((id) => {
        const m = ctx.measures.get(id)?.measure;
        if (!m) return [];
        const prompt = 'What was ' + m.name + ' in ' + formatPeriod(period) + '?';
        const r = ask(prompt);
        return r.kind === 'answer' &&
          r.query.measures.join() === id &&
          r.query.periods.join() === period &&
          r.citations.length
          ? [{ label: m.name, question: prompt }]
          : [];
      });
      return choose(
        'Which gas figure do you mean?',
        'Several gas measures are available for ' + formatPeriod(period) + '.',
        options,
        ctx,
      );
    }
  }
  // A named series keeps the site's most-recent-month convention. With only a
  // number of barrels and a month, offer dated questions instead of guessing both
  // a series and a year. Keep the original units and recheck each option.
  if (
    (base.kind !== 'not_covered' && base.query.operation !== 'point') ||
    base.query.measures.length > 1 ||
    !/^(?:(?:in|for|during) [a-z]+ )?how many barrels(?: (?:a|per|each) day)? (?:did (?:we|nigeria) produce|were produced)(?: (?:in|for|during) [a-z]+)?$/.test(
      q,
    )
  )
    return;
  const month = monthNames.findIndex((m) => q.split(' ').includes(m.toLowerCase()));
  if (month < 0) return;
  const label = monthNames[month]!;
  const id = base.query.measures[0] ?? 'combined';
  if (id !== 'combined') return;
  const rows = ctx.measures
    .get(id)
    ?.measure.months.filter(
      (row) => row.value !== null && row.period.endsWith('-' + String(month + 1).padStart(2, '0')),
    )
    .slice(-5)
    .reverse();
  if (!rows || rows.length < 2) return;
  const options = rows.flatMap(({ period }) => {
    const prompt =
      'What was oil and condensate production in ' +
      formatPeriod(period) +
      (q.includes('day') ? ' in barrels per day?' : ' in barrels?');
    const r = ask(prompt);
    return r.kind === 'answer' &&
      r.query.measures.join() === id &&
      r.query.periods.join() === period &&
      r.query.operation === 'point' &&
      r.citations.length
      ? [{ label: formatPeriod(period) + ' · Oil and condensate', question: prompt }]
      : [];
  });
  return choose(
    'Which year do you mean?',
    label + ' appears in several years of published data.',
    options,
    ctx,
  );
}
