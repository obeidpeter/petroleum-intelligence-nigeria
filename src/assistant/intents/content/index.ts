// The guides, the blocks of the licensing round and the tables, and events by the words of their text.
import type { TaggedQuestion } from '../../contract.ts';
import { passagesFor, type Passage } from '../passages.ts';
import { hasWord } from '../../taggers/span.ts';
import { inText, isAboutGoods } from '../business.ts';
import { possible } from '../confidence.ts';
import { noQuery } from '../../respond/blocks.ts';
import { asksForFigure, isForOthers, replyingWith, wholeQuestion, type Reply } from '../reply.ts';
import { blocksReply } from './blocks.ts';
import { eventReply } from '../calendar/event.ts';
import { guideReply } from './guide.ts';
import { tablesReply } from './tables.ts';

export default replyingWith(35, (q, ctx) => {
  const exact = blocksReply(q, ctx) ?? tablesReply(q, ctx);
  if (exact || isForOthers(q)) return exact;
  if (asksForFigure(q) || isAboutGoods(q)) return undefined;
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
  // "Is it free", "who pays you", "test": the subject is none of what the texts are about.
  if (hasWord(q.tokens, /^(it|this|that|you|your|my|free|good|bad|tests?|testing|safe|apps?)$/))
    return undefined;
  const named = passages.toSorted((a, b) => b.titled.length - a.titled.length);
  const options = named.flatMap(({ record: { kind, name } }) =>
    kind === 'event'
      ? []
      : { label: name, question: kind === 'term' ? `What is ${inText(name)}?` : name },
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
