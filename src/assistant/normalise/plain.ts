/** Text in one plain form, with the place in the original of every character. */
export interface Plain {
  text: string;
  /** For each character of the text, where its original starts and ends. */
  starts: readonly number[];
  ends: readonly number[];
}

/** Signs with several forms on keyboards and phones. */
const signs: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '‛': "'",
  '`': "'",
  '´': "'",
  ʼ: "'",
  '“': '"',
  '”': '"',
  '„': '"',
  '«': '"',
  '»': '"',
  '‐': '-',
  '‑': '-',
  '‒': '-',
  '–': '-',
  '—': '-',
  '―': '-',
  '−': '-',
  '⁄': '/',
  '∕': '/',
};

/**
 * Lower case, without accents, with one kind of quote, dash and space. Invisible characters are
 * left out. One character of the original can become several or none.
 */
export function toPlain(original: string): Plain {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  // A letter and the accents after it belong together.
  for (const { 0: cluster, index } of original.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const plain = cluster
      .replace(/^[‘’‛`´ʼ“”„«»‐‑‒–—―−⁄∕]/u, (sign) => signs[sign] ?? sign)
      .normalize('NFKD')
      .replace(/[\p{M}\p{Cf}]/gu, '')
      .toLowerCase()
      .replace(/\p{M}/gu, '')
      .replace(/[\p{Z}\p{Cc}]/gu, ' ');
    text += plain;
    for (let count = 0; count < plain.length; count++) {
      starts.push(index);
      ends.push(index + cluster.length);
    }
  }
  return { text, starts, ends };
}
