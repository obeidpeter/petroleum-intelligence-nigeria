// The calendar: what is due in a time, one deadline, and how far the licensing round has come. An
// event whose text only shares words with the question is found by content/, which searches texts.
import { isAboutGoods } from '../business.ts';
import { eventsSpokenOf, isReturnFor } from '../deadlines.ts';
import { asksForFigure, isForOthers, replyingWith } from '../reply.ts';
import { agendaReply } from './agenda.ts';
import { eventReply } from './event.ts';
import { roundReply } from './round.ts';

export default replyingWith(36, (q, ctx) => {
  const exact = roundReply(q, ctx) ?? agendaReply(q, ctx);
  if (exact || isForOthers(q) || isAboutGoods(q)) return exact;
  if (asksForFigure(q) && !isReturnFor(q)) return undefined;
  const spoken = eventsSpokenOf(q, ctx.now);
  return spoken.length ? eventReply(q, undefined, spoken, ctx) : undefined;
});
