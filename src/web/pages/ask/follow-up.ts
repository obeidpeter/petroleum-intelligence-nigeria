// Only the composer completes a short follow-up. The worker still receives one ordinary question,
// never a transcript, an earlier figure or a decision about who may see it.
import { problemWith } from '../../../shared/asking.ts';
import { addMonths, formatPeriod, isPeriod, monthNames } from '../../../shared/periods.ts';
import { questionOf, type Choice } from './reading.ts';
import type { Turn } from './talk.ts';

interface Subject {
  choice: Choice;
  month: string;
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
    (query.operation !== 'point' && query.operation !== 'latest') ||
    query.measures.length !== 1 ||
    query.periods.length !== 1
  )
    return;
  const [month] = query.periods;
  const choice = choices.find(({ id }) => id === query.measures[0]);
  if (!month || !isPeriod(month) || !choice || month < choice.from || month > choice.to) return;
  if (blocks.some((block) => block.type === 'stat' && block.period === month))
    return { choice, month };
}

/** A named month without a year stays in the year of the figure. Relative months can cross years. */
function monthOf(text: string, anchor: string): string | undefined {
  if (isPeriod(text)) return text;
  if (
    /^(?:the )?(?:previous month|month before(?: that)?|preceding month|one month earlier)$/.test(
      text,
    )
  )
    return anchor === '1950-01' ? undefined : addMonths(anchor, -1);
  if (/^(?:the )?(?:next month|month after(?: that)?|following month|one month later)$/.test(text))
    return anchor === '2099-12' ? undefined : addMonths(anchor, 1);
  if (
    /^(?:the )?(?:same month (?:last year|a year earlier|the previous year|the year before)|a year earlier|one year earlier)$/.test(
      text,
    )
  )
    return anchor.startsWith('1950') ? undefined : addMonths(anchor, -12);
  const [, name, year = anchor.slice(0, 4)] = /^([a-z]+)\.?(?: (\d{4}))?$/.exec(text) ?? [];
  if (!name) return;
  const index = monthNames.findIndex((month) => {
    const full = month.toLowerCase();
    return full === name || full.slice(0, 3) === name || (full === 'september' && name === 'sept');
  });
  const period = `${year}-${String(index + 1).padStart(2, '0')}`;
  return isPeriod(period) ? period : undefined;
}

/** Match the whole phrase. An extra place, condition or instruction must reach the worker intact. */
export function followUp(
  question: string,
  subject: Subject | undefined,
  choices: readonly Choice[],
): string | undefined {
  if (!subject || problemWith(question)) return;
  const { choice, month } = subject;
  const text = question.toLowerCase().replace(/[?.]$/, '').trim();
  const rest = text
    .replace(/^please /, '')
    .replace(/,? please$/, '')
    .replace(
      /^(?:(?:and )?(?:what|how) about |and |(?:the )?same (?:month |thing |figure |number |question )?for |(?:what was|what is|show me) (?:it|that|the figure) (?:in|for) )/,
      '',
    );
  const unit =
    /^(?:(?:can you )?(?:convert|give|express|show|put)(?: me)? (?:it|that|this|the figure) )?(?:in|as|to) (bscf|mmscf)(?:\/d| (?:a|per) day)$/.exec(
      rest,
    );
  if (
    unit &&
    /^(?:gas(?:-(?:associated|nonassociated|field-use|flared|shrinkage|utilised|exports|supply|to-power|to-industry|to-commercial))?|domestic)$/.test(
      choice.id,
    )
  ) {
    const suffix = unit[1] === 'bscf' ? 'Bscf/d' : 'MMSCF/d';
    const full = 'What was ' + choice.inText + ' in ' + formatPeriod(month) + ' in ' + suffix + '?';
    return problemWith(full) ? undefined : full;
  }
  const comparison =
    /^(?:(?:compare(?:d| (?:it|that|this)(?: figure)?)?|how (?:does|did) (?:it|that|this) compare) (?:with|to|against)|vs\.?|versus) (.+)$/.exec(
      rest,
    );
  const period = monthOf(comparison?.[1] ?? rest.replace(/^(?:in|for) /, ''), month);
  let measure = choice;
  if (period) {
    if (comparison && period === month) return;
  } else {
    if (comparison || rest === text) return;
    const name = rest
      .replace(/^the /, '')
      .replace(/ (?:in|for) (?:the same month|that month)$/, '');
    const [other, ambiguous] = choices.filter((item) =>
      [item.name, ...(item.aliases ?? [])].some((alias) => alias.toLowerCase() === name),
    );
    if (!other || ambiguous) return;
    measure = other;
  }
  // Keep missing months intact. Before the NUPRC series begins, an unqualified request for
  // crude would switch to the Central Bank series, which can have a different figure.
  const target = period ?? month;
  const source =
    measure.id === 'crude' && target < measure.from && choices.some(({ id }) => id === 'crude-cbn');
  const next = questionOf(
    { measure: measure.id, month: target, against: comparison ? month : '' },
    source ? [{ ...measure, inText: `${measure.inText} from NUPRC` }] : choices,
  );
  return problemWith(next) ? undefined : next;
}
