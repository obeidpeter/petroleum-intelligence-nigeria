// Puts everyday sentences into the words of the site, see lexicon/rewordings.ts.
import type { Token } from '../contract.ts';
import { mayMatch } from '../lexicon/anchors.ts';
import { rewordings } from '../lexicon/rewordings.ts';

/** The tokens as one line, and where each of them stands in it. */
function lineOf(tokens: readonly Token[]) {
  const starts: number[] = [];
  let line = '';
  for (const { text, gap } of tokens) {
    const stop = /[.;:?!]/.test(gap) ? '.' : gap.includes(',') ? ',' : '';
    if (line) line += `${stop} `;
    starts.push(line.length);
    line += text;
  }
  return { line, starts };
}

/** Rewrites what a pattern finds. The words of its groups stay the tokens that they are. */
export function reword(tokens: readonly Token[]): Token[] {
  let result = [...tokens];
  let { line, starts } = lineOf(result);
  for (const [pattern, to] of rewordings) {
    const found = mayMatch(pattern, line) && pattern.exec(line);
    if (!found) continue;
    const within = ([from, end]: readonly [number, number] = [0, 0]) =>
      result.filter((_, at) => (starts[at] as number) >= from && (starts[at] as number) < end);
    const { indices } = found as RegExpExecArray & { indices: [number, number][] };
    const whole = within(indices[0]);
    const [first, last] = [whole[0], whole.at(-1)] as [Token, Token];
    const kept = new Set(indices.slice(1).flatMap((range) => within(range)));
    // A new word stands for all the words that have gone.
    const gone = whole.filter((token) => !kept.has(token));
    const [from = first, end = last] = [gone[0], gone.at(-1)];
    const written = to.match(/\$\d|[a-z]+|\d+/g) ?? [];
    const words = written.flatMap((word): Token[] =>
      word.startsWith('$')
        ? within(indices[Number(word[1])])
        : [
            {
              ...from,
              end: end.end,
              text: word,
              surface: word,
              gap: '',
              capitalised: false,
              possessive: false,
            },
          ],
    );
    words.forEach((word, at) => {
      if (!kept.has(word)) {
        delete word.number;
        if (/^\d/.test(word.text)) word.number = Number(word.text);
      }
      if (!at) words[0] = { ...word, gap: first.gap };
    });
    const start = result.indexOf(first);
    result = [...result.slice(0, start), ...words, ...result.slice(start + whole.length)];
    ({ line, starts } = lineOf(result));
  }
  return result.map((token, index) => (token.index === index ? token : { ...token, index }));
}
