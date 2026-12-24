// Picks what a result shows of its page: how the text begins, or the sentence with the words when
// they stand further down.
import { firstSentence, shorten } from '../../lib/text.ts';
import { markWords, simplify } from '../../lib/words.ts';

/** As much as fits into three lines on a wide screen. */
const most = 240;

/** The first sentences of a text, as many as fit into this many characters. */
export function beginning(text: string, room = most): string {
  let shown = '';
  for (const sentence of sentencesOf(text)) {
    const longer = `${shown} ${sentence}`.trim();
    if (longer.length > room) break;
    shown = longer;
  }
  return shown || shorten(text, room);
}

/**
 * The sentence of the texts that has the most of these words, cut to size around the first of them.
 * Undefined when no sentence has any.
 */
export function sentenceWith(
  texts: readonly string[],
  wanted: readonly string[],
): string | undefined {
  let best: { sentence: string; count: number } | undefined;
  for (const text of texts) {
    // Most texts have none of the words, and to know that is quick.
    if (!countWanted(text, wanted)) continue;
    for (const sentence of sentencesOf(text)) {
      const count = countWanted(sentence, wanted);
      if (count > (best?.count ?? 0)) best = { sentence, count };
    }
  }
  return best && cutAround(best.sentence, wanted);
}

/** How many of the words a text has. */
export function countWanted(text: string, wanted: readonly string[]): number {
  const simple = ` ${simplify(text)} `;
  return wanted.filter((word) => simple.includes(word.length > 2 ? ` ${word}` : ` ${word} `))
    .length;
}

function* sentencesOf(text: string): Generator<string> {
  for (let rest = text; rest;) {
    const sentence = firstSentence(rest);
    yield sentence;
    rest = rest.slice(sentence.length).trim();
  }
}

function cutAround(sentence: string, wanted: readonly string[]): string {
  if (sentence.length <= most) return sentence;
  const [before] = markWords(sentence, wanted);
  const at = before && !before.wanted ? before.text.length : 0;
  if (at < most / 2) return shorten(sentence, most);
  // Some words before it say what it is about.
  const start = sentence.indexOf(' ', at - most / 3) + 1;
  return `…${shorten(sentence.slice(start), most)}`;
}
