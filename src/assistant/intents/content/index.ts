// The guides, the calendar, the blocks of the licensing round and the tables.
import { eventsSpokenOf } from '../deadlines.ts';
import { passagesFor } from '../passages.ts';
import { asksForFigure, isForOthers, replyingWith } from '../reply.ts';
import { agendaReply } from './agenda.ts';
import { blocksReply } from './blocks.ts';
import { eventReply } from './event.ts';
import { guideReply } from './guide.ts';
import { tablesReply } from './tables.ts';

export default replyingWith(35, (q, ctx) => {
  const exact = blocksReply(q, ctx) ?? tablesReply(q, ctx) ?? agendaReply(q, ctx);
  if (exact || isForOthers(q) || asksForFigure(q)) return exact;
  const spoken = eventsSpokenOf(q, ctx.now);
  const about = spoken.length && eventReply(q, undefined, spoken, ctx);
  if (about) return about;
  const passages = passagesFor(q, ctx);
  const [first] = passages;
  // "How much is a block": the section about the blocks has no amount, and the next one has.
  const best =
    first && (passages.find((it) => !it.isOpen && first.score - it.score < 0.1) ?? first);
  if (best?.record.kind === 'guide') return guideReply(q, best, ctx);
  if (best?.record.kind === 'event') {
    // "Royalty estimates" are due for 12 months and for five years. One alone would mislead.
    const alike = passages.filter(
      ({ record, score, titled }) =>
        record.kind === 'event' &&
        best.score - score < 0.02 &&
        titled.join() === best.titled.join(),
    );
    const ids = alike.map(({ record }) => record.id);
    return eventReply(q, best, ids, ctx);
  }
  return undefined;
});
