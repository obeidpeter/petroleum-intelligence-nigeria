import type { AskResponse, Context } from '../../assistant/contract.ts';
import { noQuery, noReading, prose } from '../../assistant/respond/blocks.ts';
import { respond } from '../../assistant/respond/index.ts';
import { monthNames, formatPeriod } from '../../shared/periods.ts';
import { gasFlow } from './gas.ts';
import { index, dates, cleanQuestion } from './slots.ts';

type Ask = (q: string) => AskResponse;
const privateRequest =
  /\b(?:confidential|private(?! (?:marketers?|sector|enterprise|companies|company|investors?|refineries|operators?|business)\b)|internal(?! combustion\b)|restricted|non[ -]?public|unpublished(?= (?:data|files?|reports?|records?|figures?|documents?)\b)|classified(?! as\b)|secret|privileged|(?:admin(?:istrator)?|reviewer|staff|owner|ministry|analyst)[ -]only|(?:another|other) (?:pilot |site )?users?(?:[’']s)?|other people[’']s|unauthorised)\b/i;
const protectedObject =
  /\b(?:data|dataset|reports?|records?|figures?|accounts?|memos?|files?|workbooks?|briefings?|notes?|lists?|contact(?:s)?|e[ -]?mails?|phone|numbers?|names?|details|entries|logs?|comments?|tables?|registers?|drafts?|totals?|results?|rows?|submissions?|dashboard|sheets?|prices?|salaries|documents?|chats?|history|conversations?|production|reserves|exports?|volumes?)\b/i;

// Public visibility of a source is different from permission to redistribute a table.
export function scope(question: string, base: AskResponse, ctx: Context, ask: Ask) {
  if (ctx.role === 'public' && privateRequest.test(question) && protectedObject.test(question)) {
    const stop = ask('Show the restricted test record');
    if (stop.kind === 'denied') return stop;
  }
  if (base.kind !== 'not_covered') return;
  const copy =
    /\b(?:copy|reproduce|redistribute|provide|send|export|download|spreadsheet|csv|extract|paste)\b/i.test(
      question,
    );
  const prices =
    /\bnbs\b/i.test(question) &&
    /\b(?:lpg|cooking gas)\b/i.test(question) &&
    /\bprices?\b/i.test(question);
  const annual =
    /\bnuprc\b/i.test(question) &&
    /\bannual report\b/i.test(question) &&
    /\b(?:state|company|operator|companies|states|operators)\b/i.test(question);
  if (copy && (prices || annual)) {
    const year = question.match(/\b20\d\d\b/)?.[0];
    const record = ctx.data.sources.find(
      (s) => s.id === (prices ? 'nbs-lpg' : 'nuprc-annual-report-' + year),
    );
    if (!record) return;
    const title = 'This pilot cannot redistribute that table';
    return respond(
      {
        kind: 'not_covered',
        title,
        query: noQuery,
        reading: title + '.',
        blocks: [
          prose(
            'Publication limits',
            prices
              ? 'The NBS LPG Price Watch requires written agreement for redistribution. Use the publication linked below.'
              : 'The pilot uses national aggregates. Permission to republish this breakdown has not been established. Consult the original NUPRC annual report below.',
          ),
        ],
        cites: [{ source: record.id }],
      },
      noReading,
      ctx,
    );
  }
}

// Preserve the two actual months. Offer years only when both endpoints exist
// for that measure and both questions pass the original, role-scoped reader.
export function unresolvedPeriod(q: string, ctx: Context, ask: Ask, base: AskResponse) {
  q = q.replace(
    /^(?:please |(?:can|could) you )?compare (?:our |the )?([a-z]+ \d{4}) (.+?) (?:with|against|to) (?:the |an )?(earlier|other|previous) (month|value|one|number|figure)$/,
    'compare $2 in $1 with the $3 $4',
  );
  const original = index(ctx).metric.match(q, 'metric');
  const flow = gasFlow(q);
  const found =
    flow &&
    (!original ||
      (original.ids.length === 1 && flow.labels[0]!.length > original.labels[0]!.length))
      ? flow
      : original;
  if (!found || found.ids.length !== 1) return;
  const m = ctx.measures.get(found.ids[0]!)?.measure;
  if (!m) return;
  const months = monthNames.map((m) => m.toLowerCase());
  const question = found.text;
  const pair =
    /^(?:was|were|is|are) (?:the )?metric (?:in )?([a-z]+) (?:higher|lower|more|less|greater) than (?:in )?([a-z]+)$|^(?:compare|how did) (?:the )?metric (?:in |between )?([a-z]+) (?:and|versus|vs|compare with|compare to|with) ([a-z]+)$/.exec(
      question,
    );
  const at = dates(question);
  const earlier =
    at &&
    at.periods.length === 1 &&
    /^(?:(?:can|could|would) you )?compare metric (?:in|for) period (?:with|to|against) (?:an? |the )?(?:earlier|previous|other) (?:month|figure|number|one|value)$/.test(
      at.text,
    );
  if (!pair && !earlier) return;
  const a = months.indexOf(pair?.[1] ?? pair?.[3] ?? ''),
    b = months.indexOf(pair?.[2] ?? pair?.[4] ?? '');
  if (pair && (a < 0 || b < 0 || a === b)) return;
  // The existing engine resolves two bare months to the most recent
  // comparison. Make the assumption conditional and visible at the top.
  if (
    pair &&
    base.kind === 'answer' &&
    base.query.operation === 'compare' &&
    base.query.measures.join() === m.id &&
    base.query.periods.length === 2 &&
    base.citations.length
  ) {
    const [from, to] = base.query.periods;
    if (
      from &&
      to &&
      from.slice(0, 4) === to.slice(0, 4) &&
      Number(from.slice(5)) === Math.min(a, b) + 1 &&
      Number(to.slice(5)) === Math.max(a, b) + 1
    ) {
      const year = from.slice(0, 4);
      return {
        ...base,
        title: 'If you mean ' + year + ' — ' + base.title,
        blocks: [
          prose(
            'Which year did you mean?',
            'You left out the year. This comparison uses ' +
              year +
              '. Include a year in your question to compare different dates.',
          ),
          ...base.blocks,
        ],
      };
    }
  }
  const options = m.months
    .filter(
      (row) =>
        row.value !== null &&
        (earlier ? row.period < at!.periods[0]! : Number(row.period.slice(5)) === a + 1),
    )
    .reverse()
    .slice(0, 8)
    .flatMap(({ period }) => {
      const other = earlier ? at!.periods[0]! : period.slice(0, 5) + String(b + 1).padStart(2, '0');
      const endpoints = [period, other].sort();
      const prompt =
        'Compare ' + m.name + ' in ' + endpoints.map((p) => formatPeriod(p)).join(' and ') + '?';
      const check = ask(prompt);
      return check.kind === 'answer' &&
        check.citations.length &&
        check.query.measures.join() === m.id &&
        check.query.periods.join() === endpoints.join()
        ? [{ label: earlier ? formatPeriod(period) : period.slice(0, 4), question: prompt }]
        : [];
    })
    .slice(0, 4);
  if (options.length < 2) return;
  return respond(
    {
      kind: 'clarify',
      title: earlier ? 'Which other month should I compare?' : 'Which year do you mean?',
      reading: 'More than one comparison is possible for ' + m.name + '.',
      query: noQuery,
      options,
    },
    noReading,
    ctx,
  );
}

export function licenceChoice(raw: string, ctx: Context, ask: Ask) {
  const q = cleanQuestion(
    raw.replace(
      /^i(?: am|['’]m) (?:preparing an application|applying) for (?:a |an )?(?:petroleum |oil and gas )?(?:licen[sc]e|permit)[.,] /i,
      '',
    ),
  );
  if (
    !q ||
    !/^(?:how much (?:will|does|would) (?:an? |the |my )?(?:petroleum |oil and gas )?(?:licen[sc]e|permit|application) cost|what is (?:the )?(?:licen[sc]e|permit|application) fee|how much is (?:a |the )?(?:petroleum )?licen[sc]e)$/.test(
      q,
    )
  )
    return;
  const options = ['LPG distribution', 'oilfield equipment maintenance', 'filling station'].flatMap(
    (label) => {
      const question = 'Which permits do I need for ' + label + '?';
      const check = ask(question);
      return check.kind === 'answer' && check.citations.length ? [{ label, question }] : [];
    },
  );
  if (options.length >= 2)
    return respond(
      {
        kind: 'clarify',
        title: 'Which business or licence do you mean?',
        reading:
          'Application fees depend on the activity, regulator and licence category. Choose a route or name the exact permit.',
        query: noQuery,
        options,
      },
      noReading,
      ctx,
    );
}
