// How a question travels to the page that answers it. It is sent in the body of a request and never
// stands in the query of an address, which logs keep. In a link it follows the "#", which a browser
// keeps to itself.
import { linkAddress } from './links.ts';

/** How many characters a question may have. A longer one is refused and never cut. */
export const longestQuestion = 420;

/** The end of a question often holds what narrows it down, so nothing is left out of it. */
export const tooLongQuestion = `This question is too long. The assistant reads ${longestQuestion} characters at most, so ask in fewer words, or ask one thing at a time.`;

/**
 * A question as it is shown, sent and cited. Signs that nobody sees are taken out: one of them turns
 * the text after it round, and a question of nothing else would look empty.
 */
export const cleanQuestion = (text: string): string =>
  text
    .replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '')
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim();

/** Why the page does not ask a question that was typed, sent with a form or read from a link. */
export const problemWith = (question: string): string | undefined =>
  !question
    ? 'Type a question first.'
    : question.length > longestQuestion
      ? tooLongQuestion
      : undefined;

/** The address that asks a question when it is opened: "/ask#q=What%20is%20a%20barrel%3F". */
export const askAddress = (question: string): string =>
  linkAddress(
    'ask',
    {},
    // Half of an emoji, which a cut leaves behind, has no place in an address.
    `q=${encodeURIComponent(question.replace(/\p{Surrogate}/gu, '\uFFFD'))}`,
  );

/** The question in the part of an address from the "#" on, or nothing when there is none. */
export function questionIn(hash: string): string | undefined {
  const [, text = ''] = /^#q=(.*)$/s.exec(hash) ?? [];
  let question = text;
  try {
    question = decodeURIComponent(text);
  } catch {
    // Somebody wrote a lone "%" by hand. The words can be read all the same.
  }
  return cleanQuestion(question) || undefined;
}

/**
 * A question that a text tells the reader to ask, as the page finds it after a colon or an opening
 * quotation mark to offer it as a button. It begins with a capital and ends at its question mark.
 * A sign in between that could end it early makes it none.
 */
export const askedInText = /\p{Lu}[^“”"?:]{6,200}\?/u;

const beginnings =
  /^(what|whats|what['’]s|which|who|whose|where|when|why|how|is|are|was|were|do|does|did|can|could|should|may|must|will|would|has|have|had|compare|show|list|tell|give|explain)\b/i;

/** True for words that read like a question and not like a name to look up. */
export function isQuestion(words: string): boolean {
  const text = words.trim();
  const count = text.split(/\s+/).length;
  return count > 1 && (text.endsWith('?') || (count > 2 && beginnings.test(text)));
}
