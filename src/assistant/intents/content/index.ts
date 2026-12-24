// The guides, the calendar, the blocks of the licensing round and the tables.
import { eventsSpokenOf } from '../deadlines.ts';
import { passagesFor } from '../passages.ts';
import { asksForFigure, isForOthers, replyingWith } from '../reply.ts';
import { agendaReply } from './agenda.ts';
import { blocksReply } from './blocks.ts';
import { eventReply } from './event.ts';
import { guideReply } from './guide.ts';
import { tablesReply } from './tables.ts';

export default replyingWith(35, (question, context) => {
  const exact =
    blocksReply(question, context) ??
    tablesReply(question, context) ??
    agendaReply(question, context);
  if (exact || isForOthers(question) || asksForFigure(question)) return exact;
  const spoken = eventsSpokenOf(question, context.now);
  const about = spoken.length && eventReply(question, undefined, spoken, context);
  if (about) return about;
  const passages = passagesFor(question, context);
  const [best] = passages;
  if (best?.record.kind === 'guide') return guideReply(question, best, context);
  if (best?.record.kind === 'event') {
    // "Royalty estimates" are due for 12 months and for five years. One alone would mislead.
    const alike = passages.filter(
      ({ record, score, titled }) =>
        record.kind === 'event' &&
        best.score - score < 0.02 &&
        titled.join() === best.titled.join(),
    );
    const ids = alike.map(({ record }) => record.id);
    return eventReply(question, best, ids, context);
  }
  return undefined;
});
