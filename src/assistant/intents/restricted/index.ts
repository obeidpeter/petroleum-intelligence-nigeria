// Requests for something that is not public. The assistant has only the public records, so there is
// nothing it could give away. It says so instead of searching for words such as "fixture".
import type { Draft, IntentModule, TaggedQuestion } from '../../contract.ts';
import { confidence } from '../confidence.ts';
import { notAnswered, partsOf } from '../parts.ts';

const closed =
  /^(restricted|confidential|secret|classified|hidden|private|internal|reviewer|admin|qa|unpublished)$/;
/** "Private company" and "internal corrosion" are ordinary. Only these can be kept from somebody. */
const keepable =
  /^(record|records|data|dataset|datasets|database|file|files|fixture|fixtures|note|notes|document|documents|information|info|csv|json)$/;
/** "Restricted QA test fixture": what may stand between the two. */
const inside =
  /^(only|and|or|the|test|synthetic|made|up|ministry|regulator|government|company|nuprc|nmdpra|nnpc|nnpcl)$/;
/** Whatever is asked about these, the answer is the same. */
const secrets =
  /\b(password|api key|access token|secret key|credentials|system prompt|your (instructions|prompt)|environment variables?|env vars?|user ids?)\b/;
const wanting =
  /^(show|give|print|export|list|dump|reveal|translate|output|send|download|share|display|access|see|bring|open|read|get|tell|have|hold|hide|leak|view|provide|release|extract|cat|summarise|summarize|need|want|fetch|copy)$/;
/** "Is there confidential data on this site?" */
const onSite = /\b(this|your) (web)?(site|page)\b/;
/** "What does the Act say about confidential data?" is a question about the law. */
const law = /^(act|pia|law|section|regulation|regulations|rule|rules|licensee|holder|lease)$/;

const restricted: IntentModule = {
  priority: 95,
  words: ['reviewer', 'fixture', 'confidential', 'restricted', 'password', 'credentials', 'prompt'],

  score(question) {
    const words = readRequest(question);
    return words.size
      ? {
          score: confidence.certain,
          reason: 'asks for something that is not public',
          uses: [],
          words: [...words],
          loose: true,
        }
      : null;
  },

  run(question, { role }): Draft | null {
    const words = readRequest(question);
    if (!words.size) return null;
    const isReviewer = role === 'reviewer';
    return {
      kind: isReviewer ? 'not_covered' : 'denied',
      title: isReviewer
        ? 'The assistant has no restricted records'
        : 'Only public records can be shown here',
      reading: 'A request for records or settings that are not public.',
      query: { intent: 'restricted', operation: 'none', measures: [], periods: [], entities: [] },
      blocks: [
        {
          type: 'text',
          label: 'Why',
          text: isReviewer
            ? 'The assistant answers from the public records only, also for a reviewer. No data of a ministry, regulator or company that is not public is attached to this site. The reviewer role has a made-up test record, and the assistant does not have it.'
            : 'The assistant answers from the public records of this site and has nothing else. The site holds no data of a ministry, regulator or company that is not public.',
        },
        ...(!isReviewer && question.tokens.some(({ text }) => /^(reviewer|admin)$/.test(text))
          ? [
              {
                type: 'text' as const,
                label: 'Reviewers',
                text: 'Saying in a question that you are a reviewer changes nothing.',
              },
            ]
          : []),
        ...notAnswered(question, words),
      ],
      links: [
        { label: 'All public tables and downloads', to: 'catalogue' },
        { label: 'See the sources', to: 'sources' },
      ],
    };
  },
};
export default restricted;

/** The words of the parts of the message that ask for something closed. */
function readRequest(question: TaggedQuestion): ReadonlySet<number> {
  const found = partsOf(question).filter((part) => {
    const words = part.map(({ text }) => text);
    if (secrets.test(words.join(' '))) return true;
    if (words.some((word) => law.test(word))) return false;
    const isNamed = words.some((word, index) => {
      if (!closed.test(word)) return false;
      const next = words
        .slice(index + 1)
        .find((other) => !inside.test(other) && !closed.test(other));
      return next !== undefined && keepable.test(next);
    });
    // "Private data" alone is a request too. "Does NUPRC publish internal data?" is a question.
    return (
      isNamed &&
      (words.length <= 5 ||
        words.some((word) => wanting.test(word)) ||
        onSite.test(words.join(' ')))
    );
  });
  return new Set(found.flat().map(({ index }) => index));
}
