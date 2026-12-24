// What a word means, in what two words differ, and what else the definitions say.
import { asksInstitution } from '../passages.ts';
import { asksForFigure, isForOthers, replyingWith } from '../reply.ts';
import { compareReply } from './compare.ts';
import { defineReply } from './define.ts';
import { detailReply } from './detail.ts';
import { unknownReply } from './unknown.ts';
import { quotaReply } from './quota.ts';
import { read } from './read.ts';

export default replyingWith(30, (q, ctx) => {
  const quota = quotaReply(q, ctx);
  if (quota) return quota;
  const request = read(q, ctx);
  if (asksInstitution(q, ctx) || asksForFigure(q)) return undefined;
  return (
    compareReply(request, ctx) ??
    defineReply(request, ctx) ??
    unknownReply(request, ctx) ??
    (isForOthers(q) ? undefined : detailReply(q, ctx))
  );
});
