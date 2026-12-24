// A list of words in a third of the space. In a sorted list a word starts like the one before it, so
// only the number of letters they share and the rest are kept: "able", "absence", "absent" is
// "0able2sence5t". Then a pair of signs that comes often is written as one, over and over: "ti",
// "tion". The pairs stand in front, up to a space.

/** The signs that can stand for a pair. None of them needs an escape in a string of the code. */
const signs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ!#%&()*+,-./:;<=>?@[]^_{|}~';

export function pack(words: Iterable<string>): string {
  let before = '';
  let text = [...new Set(words)]
    .sort()
    .map((word) => {
      let shared = 0;
      while (shared < 9 && shared < word.length - 1 && word[shared] === before[shared]) shared++;
      before = word;
      return shared + word.slice(shared);
    })
    .join('');
  let pairs = '';
  for (const sign of signs) {
    const counts = new Map<string, number>();
    for (let at = 1; at < text.length; at++) {
      const pair = text.slice(at - 1, at + 1);
      counts.set(pair, (counts.get(pair) ?? 0) + 1);
    }
    const [best] = [...counts].sort((a, b) => b[1] - a[1]);
    // A pair takes two signs in front, so it has to save more than that.
    if (!best || best[1] < 4) break;
    text = text.replaceAll(best[0], sign);
    pairs += best[0];
  }
  return `${pairs} ${text}`;
}

export function unpack(packed: string): string[] {
  const [pairs = '', start = ''] = packed.split(' ');
  let text = start;
  for (let at = pairs.length / 2 - 1; at >= 0; at--)
    text = text.replaceAll(signs[at] as string, pairs.slice(at * 2, at * 2 + 2));
  let before = '';
  return Array.from(text.matchAll(/(\d)(\D+)/g), ([, shared, rest]) => {
    before = before.slice(0, Number(shared)) + rest;
    return before;
  });
}
