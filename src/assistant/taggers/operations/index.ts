// What is to be worked out: "highest", "by how much", "how many months above 1.7 million barrels".
// First the words are found (words.ts, senses.ts). Then those that make one calculation are put
// together (combine.ts), with the words that say how it is asked for: "which month", "in percent".
// Every word that the reading depends on is part of the span, and an answer has to use the span.
import type { Tagger } from '../../contract.ts';
import { operationWords } from '../../lexicon/words.ts';
import { sentencesOf } from '../sentence.ts';
import { spanOf } from '../span.ts';
import { combine } from './combine.ts';
import { scan } from './scan.ts';
import { cores } from './words.ts';

const operationTagger: Tagger = {
  // "Highst" is "highest", and not "highs".
  words: [
    ...operationWords,
    ...cores.words.filter((word) => word.length > 3 && !/^(highs|lows)$/.test(word)),
  ],

  tag: (question, context) =>
    sentencesOf(question, context).flatMap((sentence) =>
      combine(sentence, scan(sentence)).map(({ tokens, value }) =>
        spanOf(question, 'operation', tokens, value),
      ),
    ),

  // "Which month was the highest" and "by quarter" are no time that was left unread. "Forecast" is
  // both.
  settle: (own, rival) =>
    rival.type === 'period' &&
    rival.value.form === 'unread' &&
    !(own.type === 'operation' && own.value.name === 'unsupported')
      ? 'own'
      : undefined,
};
export default operationTagger;
