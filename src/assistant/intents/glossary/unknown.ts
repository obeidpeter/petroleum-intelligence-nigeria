// A word that the glossary does not have. The definition of a part of it would answer another
// question: "an overriding royalty interest" is no royalty.
import type { Context } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { surfaceOf } from '../../taggers/span.ts';
import { confidence } from '../confidence.ts';
import { passagesFor } from '../passages.ts';
import { saysSomething } from '../text-words.ts';
import { stepFor, type Reply } from '../reply.ts';
import type { Request } from './read.ts';

/** The subject behind such a refusal. The reply gives its own reason, so it works without it. */
const unknownId = 'undefined-term';

export function unknownReply(request: Request, context: Context): Reply | undefined {
  const { question, terms, isExplicit, isWhatIs, phrase, tail } = request;
  if (!(isExplicit || isWhatIs) || !phrase.some(saysSomething)) return undefined;
  const { spans } = question;
  /** "The API gravity of Bonny Light": both are explained, and the value is not given. */
  const isValue = isWhatIs && terms.length > 1;
  const [best] = passagesFor(question, context);
  const isAsked = (index: number) => isValue || phrase.some((token) => token.index === index);
  if (best && stepFor(best, question) !== undefined && !best.missing.some(isAsked))
    return undefined;
  const isElsewhere = spans.some(
    (span) =>
      ['measure', 'topic', 'place', 'period', 'smalltalk'].includes(span.type) ||
      (span.type === 'entity' && !['term', 'body'].includes(span.value.kind)),
  );
  if (isElsewhere && !(isExplicit && phrase.length < 3) && !isValue) return undefined;
  const words = surfaceOf(question, isValue ? [...phrase, ...tail] : phrase);
  return {
    score: isExplicit ? confidence.likely : confidence.possible,
    reason: 'the question asks for the meaning of words that the glossary does not have',
    uses: [],
    draft: {
      kind: 'not_covered',
      title: 'Not in the glossary',
      reading: isValue ? `"${words}".` : `The meaning of "${words}".`,
      query: {
        intent: 'none',
        operation: 'none',
        measures: [],
        periods: [],
        entities: [],
        ...(context.data.topics.some(({ id }) => id === unknownId) ? { topic: unknownId } : {}),
      },
      blocks: [
        {
          type: 'text',
          label: 'Why',
          text: isValue
            ? `This site explains the words and has no value for "${words}".`
            : `The glossary does not explain "${words}".`,
        },
      ],
      links: [
        ...terms.flatMap(({ id }) => linkToRecord('term', id, context) ?? []),
        { label: 'See the glossary', to: 'glossary' },
      ],
    },
  };
}
