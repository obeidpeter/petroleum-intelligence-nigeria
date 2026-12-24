// "Has Nigeria met its OPEC quota": the entry has the comparison for one month, and this site has
// none for any other month.
import type { Context, TaggedQuestion } from '../../contract.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { prose } from '../../respond/blocks.ts';
import { spansOf, wordsOf } from '../../taggers/span.ts';
import { certain } from '../confidence.ts';
import { wholeQuestion, type Reply } from '../reply.ts';
import { answerFrom, entryOf, termOf } from './entry.ts';

/** Every word that such a question may have. */
const known =
  /^(?:(?:has|have|had|did|does|do|is|are|was|were|been|we|nigeria|our|its|it|the|a|opec|oil|crude|production|output|quota|target|limit|met|meet|meeting|reach|reached|reaching|hit|exceed(?:ed|ing)?|passe?d?|beat|above|over|below|under|within|in|for|at|by|this|last|latest|month|now|currently|percent|how|far|much|january|february|march|april|may|june|july|august|september|october|november|december|20\d\d)(?: |$))+$/;
const above = /\b(met|meet|meeting|reach\w*|hit|exceed\w*|passe?d?|beat|above|over)\b/;
const below = /\b(below|under|within)\b/;

/** "… or did we not reach it": the other half of the same question. */
const orNot =
  / (or|abi)( (we|they|it|nigeria|did|do|dey|no|not|never))+( (reach|meet|met|pass|hit|make))?( am| it)?$/;

export function quotaReply(q: TaggedQuestion, ctx: Context): Reply | undefined {
  const words = wordsOf(q).replace(orNot, '');
  const term = termOf('opec-quota', ctx);
  const [, month, share] = /For (\w+ \d{4}) .* (\d+)% of it/.exec(term?.example ?? '') ?? [];
  const isOther = spansOf(q, 'period').some(
    ({ value }) =>
      value.form !== 'latest' && !(value.form === 'month' && formatPeriod(value.month) === month),
  );
  const isAsked = /\bquota\b/.test(words) && (above.test(words) || below.test(words));
  if (!term || !month || !share || !isAsked || isOther || !known.test(words)) return undefined;
  const isMet = Number(share) >= 100;
  const yes = above.test(words) === isMet ? 'Yes' : 'No';
  const lead = /^how\b/.test(words) ? '' : `${yes}. `;
  return {
    score: certain,
    reason: 'the entry compares crude oil with the quota',
    ...wholeQuestion(q),
    draft: answerFrom([term], 'define', ctx, {
      title: `${lead}Crude oil output was ${share}% of the OPEC quota in ${month}`,
      reading: `OPEC quota, glossary term: ${month}, the only month that this site has.`,
      blocks: [prose('Answer', term.example ?? ''), ...entryOf(term).slice(0, 1)],
    }),
  };
}
