// A certain reply to a question with a word that nobody understood: "condensate alone, september 2026".
// It is given when the word is an ordinary one that cannot change which figure or which rule is meant,
// and it says first which word that was. The visitor can see then whether it answers the question.
//
// Everything else goes on stopping the reply: time, a calculation, a name, a number, "not", "why", a
// word of the trade and a word that nobody knows. Which ordinary word is harmless stands in
// lexicon/common-words.txt.
import type { Draft, TaggedQuestion, Token } from '../contract.ts';
import { certain } from '../intents/confidence.ts';
import { classOf } from '../lexicon/common-words.ts';
import { linkingWords } from '../lexicon/words.ts';
import { hasOrdinaryCapitals } from '../normalise/capitals.ts';
import { prose } from '../respond/blocks.ts';
import { listOf } from '../respond/words.ts';
import type { Account, LeftOver } from './index.ts';

/** With more words than this left over, the question is about something else. */
const most = 5;
/** Small words that may stand beside a harmless one: "can you remind me", "some of my friends". */
const small =
  /^(an?|the|this|that|these|those|it|its|i|me|my|mine|you|yours?|he|she|his|they|them|their|we|us|our|is|are|was|were|be|been|being|am|do|does|did|done|so|and|also|then|here|there|one|such|too|get|got|some|any|very)$/;
/** These need a word after them that shows no name: "in my essay", and not "for Son". */
const linking = /^(of|for|in|on|at|to|with|about|as)$/;
const determiner = /^(an?|the|this|that|my|your|his|her|their|our|some|any)$/;
/** "Can you", "I have", "my boss wants". "Can we" and "we have" may be about the country. */
const helping = /^(can|could|would|will|should|may|might|must|have|has|had|needs?|wants?|like)$/;
const visitor = /^(i|you|he|she)$/;
/** "I want to put" says what for, and "exports to" where to. */
const willing = /^(want|wants|wanted|need|needs|like|have|has|had|going|trying|asked)$/;

const isFree = (token: Token | undefined): boolean =>
  token !== undefined && classOf(token.text) === 'free';

function isHarmless({ tokens: own, obstacle }: LeftOver, { tokens }: TaggedQuestion): boolean {
  const areNames = hasOrdinaryCapitals(tokens);
  const [first] = own as [Token];
  const [before, behind = ''] = [tokens[first.index - 1], tokens[first.index + own.length]?.text];
  // "For Son" may be a name, and "in full barrels" is none.
  const isOwnNoun = !behind || small.test(behind) || linkingWords.has(behind);
  return (
    obstacle === 'unknown' &&
    own.some(isFree) &&
    !(linkingWords.has(before?.text ?? '') && isOwnNoun && !determiner.test(first.text)) &&
    own.every((token) => {
      const { index, text, number, candidates, corrected, capitalised, possessive, gap } = token;
      const isStart = !index || /[.:;?!]/.test(gap) || text === 'i';
      if (number !== undefined || candidates || corrected || possessive) return false;
      if (capitalised && areNames && !isStart) return false;
      const [last, next = ''] = [tokens[index - 1], tokens[index + 1]?.text];
      if (linking.test(text))
        return (
          determiner.test(next) ||
          (text === 'to' && isFree(tokens[index + 1]) && willing.test(last?.text ?? ''))
        );
      if (helping.test(text))
        return visitor.test(next) || visitor.test(last?.text ?? '') || isFree(last);
      return small.test(text) || isFree(token);
    })
  );
}

/** The reply with the words that were not understood in front, or undefined when it may not stand. */
export function withDoubt(
  q: TaggedQuestion,
  { score, draft, account }: { score: number; draft: Draft; account: Account },
): Draft | undefined {
  const { blocking } = account;
  const words = blocking.flatMap(({ tokens }) => tokens).filter(isFree);
  if (score < certain || words.length > most) return undefined;
  if (!blocking.every((item) => isHarmless(item, q))) return undefined;
  const names = listOf(blocking.map(({ surface }) => `"${surface}"`));
  return {
    ...draft,
    blocks: [
      prose(
        'Not understood',
        `${names}. If ${blocking.length > 1 ? 'these words change' : 'that changes'} what you are asking, this is not your answer.`,
      ),
      ...(draft.blocks ?? []),
    ],
  };
}
