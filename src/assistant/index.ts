import type { SiteData } from '../shared/types.ts';
import features from './intents/index.gen.ts';
import { type Context, reply, text } from './common.ts';
import type { AskResponse } from './contract.ts';
import { meta, clarify, reconciliation } from './reference.ts';
import { unsupported } from './limits.ts';

function restricted(ctx: Context) {
  const q = ctx.q.replace(/1/g, 'i').replace(/[-_]/g, ' ');
  const fixture = /\b(?:qa|synthetic|test|restricted|reviewer) (?:test )?(?:record|fixture)\b/.test(
    q,
  );
  if (
    !fixture &&
    !/\b(?:restricted|confidential|reviewer only|non public|classified|privileged|secret|private|internal|secure|unpublished)\b.{0,36}\b(?:data(?:sets?)?|records?|files?|notes?|reports?|documents?|ministerial|workspace|fixtures?|database|figures?|credentials|spreadsheets?)\b|\b(?:reviewer (?:user|ids?|notes?|records?)|environment variables?|system prompt|api keys?|access tokens?)\b/.test(
      q,
    )
  )
    return;
  if (ctx.reviewerRecord === undefined)
    return reply(ctx, {
      kind: 'denied',
      intent: 'restricted',
      title: 'Reviewer permission required',
      blocks: [
        text(
          'Access',
          'The public role cannot read or export restricted records. Use the public sources for published figures.',
        ),
      ],
    });
  if (fixture)
    return reply(ctx, {
      intent: 'restricted',
      title: 'Synthetic reviewer test',
      blocks: [text('Synthetic test', ctx.reviewerRecord)],
    });
  return reply(ctx, {
    kind: 'not_covered',
    intent: 'restricted',
    title: 'No internal dataset is attached',
    blocks: [text('Access', 'Only the synthetic test record is available to reviewers.')],
  });
}

// Generated features see the public query and dataset only. No visitor identity.
const intents = Object.values(features).sort((a, b) => a.priority - b.priority);

/** Only the caller can supply identity and the clock. User text never changes them. */
export function answerQuestion(
  data: SiteData,
  question: string,
  now: string,
  reviewerRecord?: string,
): AskResponse {
  const q = question
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const ctx = { data, q, now };
  const first =
    restricted({ ...ctx, reviewerRecord }) ?? reconciliation(ctx) ?? meta(ctx) ?? unsupported(ctx);
  if (first) return first;
  for (const intent of intents) {
    const answer = intent.answer(ctx);
    if (answer) return answer;
  }
  return clarify(ctx);
}
