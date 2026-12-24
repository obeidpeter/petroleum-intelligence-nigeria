// What a word means, in what two words differ, and what else the definitions say.
import { asksInstitution } from '../passages.ts';
import { asksForFigure, isForOthers, replyingWith } from '../reply.ts';
import { compareReply } from './compare.ts';
import { defineReply } from './define.ts';
import { detailReply } from './detail.ts';
import { unknownReply } from './unknown.ts';
import { read } from './read.ts';

export default replyingWith(30, (question, ctx) => {
  const request = read(question, ctx);
  if (asksInstitution(question, ctx) || asksForFigure(question)) return undefined;
  return (
    compareReply(request, ctx) ??
    defineReply(request, ctx) ??
    unknownReply(request, ctx) ??
    (isForOthers(question) ? undefined : detailReply(question, ctx))
  );
});
