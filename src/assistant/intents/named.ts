// Which record is meant when records of several kinds have one name: "NUPRC" is a regulator and a
// glossary term, "filling station" a business route and a term. Every intent about records asks
// here, so that they agree on who answers.
import type {
  Context,
  EntityKind,
  EntityValue,
  QuestionValue,
  Span,
  TaggedQuestion,
} from '../contract.ts';
import { spansOf } from '../taggers/span.ts';
import { unique } from '../../shared/unique.ts';

/** What people mostly mean by a name. A kind that is not in the list comes last. */
const usual: readonly EntityKind[] = [
  'asset',
  'block',
  'body',
  'route',
  'layer',
  'table',
  'guide',
  'event',
  'term',
];

/** The kinds that come before those, by what the question asks. */
const preferred: Partial<Record<QuestionValue['word'], readonly EntityKind[]>> = {
  meaning: ['term'],
  where: ['asset', 'block', 'layer'],
  who: ['body'],
  when: ['event'],
};

/** "What is a marginal field?" asks for the meaning too, when the name is all there is. */
function isDefinition({ tokens }: TaggedQuestion, { start, end }: Span): boolean {
  const word = (index: number) => tokens[index]?.text ?? '';
  const first = /^(a|an|the)$/.test(word(start - 1)) ? start - 1 : start;
  const isLast = end === tokens.length || /[.;?!]/.test(tokens[end]?.gap ?? '');
  return isLast && word(first - 2) === 'what' && /^(is|are)$/.test(word(first - 1));
}

/** The kinds in the order in which they fit a name in this question. */
function orderOfKinds(q: TaggedQuestion, name: Span<'entity'>): EntityKind[] {
  const asked = isDefinition(q, name)
    ? ['meaning' as const]
    : spansOf(q, 'question').map((span) => span.value.word);
  return unique([...asked.flatMap((word) => preferred[word] ?? []), ...usual]);
}

/**
 * The names of records in a question, each with the one kind that fits best. An intent answers for
 * a name only when its own kind is the one given here. The other spans over the same words need no
 * mention: accounting looks at words, and one used span is enough for a word.
 */
export function namedRecords(q: TaggedQuestion, { lexicon }: Context): Span<'entity'>[] {
  const names = new Map<string, Span<'entity'>[]>();
  for (const span of spansOf(q, 'entity')) {
    const words = span.tokens.join();
    names.set(words, [...(names.get(words) ?? []), span]);
  }
  /** An institution that published nothing here is known from its glossary term alone. */
  const isOnlyTerm = ({ kind, ids }: EntityValue) =>
    kind === 'body' && ids.every((id) => !lexicon.bodies.get(id)?.sources.length);
  return [...names.values()].flatMap((spans) => {
    const [first] = spans;
    if (!first) return [];
    const order = orderOfKinds(q, first);
    const placeOf = ({ value }: Span<'entity'>) => {
      const place = order.indexOf(value.kind);
      return place < 0 || isOnlyTerm(value) ? order.length : place;
    };
    // An id is a weaker sign than a name, see Entry.by.
    return (
      spans.toSorted((a, b) => b.confidence - a.confidence || placeOf(a) - placeOf(b))[0] ?? []
    );
  });
}
