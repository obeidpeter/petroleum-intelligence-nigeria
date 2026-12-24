// A question that a definition answers besides the meaning: who does it, how many litres it is,
// whether it still exists.
import type { Context, Span, TaggedQuestion } from '../../contract.ts';
import { listOf, recordHeadline } from '../../respond/words.ts';
import { spansOf } from '../../taggers/span.ts';
import { alsoNamed, passagesFor } from '../passages.ts';
import { blocksOf, stepFor, takenIn, type Reply } from '../reply.ts';
import { splitWords } from '../text-words.ts';
import { answerFrom, entryOf, termOf } from './entry.ts';

export function detailReply(question: TaggedQuestion, context: Context): Reply | undefined {
  const [best] = passagesFor(question, context);
  if (best?.record.kind !== 'term') return undefined;
  // The licence for a business is a matter for the intent about routes, and a value that the site
  // does not have one for the intent about subjects that are not covered.
  const entities = spansOf(question, 'entity');
  if (entities.some(({ value }) => value.kind === 'route')) return undefined;
  if (/^what$/.test(question.tokens[0]?.text ?? '') && spansOf(question, 'topic').length)
    return undefined;
  const term = termOf(best.record.id, context);
  const score = stepFor(best, question);
  const taken = score && takenIn(question, best, context);
  if (!term || !taken) return undefined;
  // "A permit to work before entering a tank" is about two entries.
  const inText = new Set(splitWords(best.text));
  const isIn = ({ value }: Span<'entity'>) =>
    value.kind === 'term' && !value.ids.includes(term.id) && inText.has(value.ids[0]!);
  const id = entities.find(isIn)?.value.ids[0] ?? alsoNamed(question, context);
  const other = termOf(id ?? '', context);
  const terms = [term, ...(other && other.id !== term.id ? [other] : [])];
  const title = listOf(terms.map((entry) => entry.term));
  return {
    score,
    reason: `the entry "${term.term}" speaks of ${Math.round(best.score * 100)}% of the question`,
    ...taken,
    loose: true,
    draft: answerFrom(terms, 'define', context, {
      title,
      reading: `${recordHeadline(title, other ? 'glossary terms' : 'glossary term')}.`,
      blocks: [
        ...blocksOf(best, 'Answer', 'More from this entry'),
        ...(best.part.role === 'example'
          ? [{ type: 'text' as const, label: 'Definition', text: term.definition }]
          : []),
        ...terms.slice(1).flatMap((entry) => entryOf(entry).slice(0, 1)),
      ],
    }),
  };
}
