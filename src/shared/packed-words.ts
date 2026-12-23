// A sorted list of words in half the space. A word starts like the one before it, so only the number
// of letters they share and the rest are kept: "able", "absence", "absent" is "0able2sence5t".

export function pack(words: Iterable<string>): string {
  let before = '';
  return [...new Set(words)]
    .sort()
    .map((word) => {
      let shared = 0;
      while (shared < 9 && shared < word.length - 1 && word[shared] === before[shared]) shared++;
      before = word;
      return shared + word.slice(shared);
    })
    .join('');
}

export function unpack(text: string): string[] {
  let before = '';
  return Array.from(text.matchAll(/(\d)(\D+)/g), ([, shared, rest]) => {
    before = before.slice(0, Number(shared)) + rest;
    return before;
  });
}
