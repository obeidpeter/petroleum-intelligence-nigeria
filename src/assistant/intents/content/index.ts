// The guides, the calendar, the blocks of the licensing round and the tables.
import type { TaggedQuestion } from '../../contract.ts';
import { eventsSpokenOf } from '../deadlines.ts';
import { passagesFor, type Passage } from '../passages.ts';
import { isAboutGoods } from '../business.ts';
import { possible } from '../confidence.ts';
import { noQuery } from '../../respond/blocks.ts';
import { lowerFirst } from '../../respond/words.ts';
import { asksForFigure, isForOthers, replyingWith, wholeQuestion, type Reply } from '../reply.ts';
import { agendaReply } from './agenda.ts';
import { blocksReply } from './blocks.ts';
import { eventReply } from './event.ts';
import { guideReply } from './guide.ts';
import { tablesReply } from './tables.ts';

export default replyingWith(35, (q, ctx) => {
  const exact = blocksReply(q, ctx) ?? tablesReply(q, ctx) ?? agendaReply(q, ctx);
  if (exact || isForOthers(q) || asksForFigure(q) || isAboutGoods(q)) return exact;
  const spoken = eventsSpokenOf(q, ctx.now);
  const about = spoken.length && eventReply(q, undefined, spoken, ctx);
  if (about) return about;
  const passages = passagesFor(q, ctx);
  const [first] = passages;
  if (first?.isVague) return askWhichText(q, passages);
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

/** One word is in several texts: which one? */
function askWhichText(q: TaggedQuestion, passages: readonly Passage[]): Reply | undefined {
  if (q.spans.some(({ type, optional }) => !optional && type !== 'question')) return undefined;
  const options = passages.flatMap(({ record: { kind, name } }) =>
    kind === 'event'
      ? []
      : { label: name, question: kind === 'term' ? `What is ${lowerFirst(name)}?` : name },
  );
  return {
    score: possible,
    reason: 'one word that several texts have',
    ...wholeQuestion(q),
    draft: {
      kind: 'clarify',
      title: 'What do you want to know?',
      reading: `"${q.original.trim()}" is in several texts.`,
      query: { ...noQuery, intent: 'content' },
      options: options.slice(0, 4),
    },
  };
}
