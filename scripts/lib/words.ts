import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pack } from '../../src/shared/packed-words.ts';

const list = 'src/assistant/lexicon/common-words.txt';

/** The words of the list. Lines that start with # are comments. */
export const readWords = (text: string): string[] =>
  text.replace(/^#.*$/gm, '').split(/\s+/).filter(Boolean);

/** Writes the list of ordinary words in the short form that the worker carries. */
export async function writeWords(root: string): Promise<void> {
  const words = readWords(await readFile(join(root, list), 'utf8'));
  const odd = words.find((word) => !/^[a-z]{4,}$/.test(word));
  if (odd) throw new Error(`${list}: "${odd}" is not a word of four or more small letters`);
  const content = [
    '// Written by scripts/generate.ts from common-words.txt. Do not edit it.',
    `export default '${pack(words)}';`,
    '',
  ].join('\n');
  // An unchanged file is left alone. Otherwise the dev server would see a change and rebuild.
  const file = join(root, list.replace(/txt$/, 'gen.ts'));
  const current = await readFile(file, 'utf8').catch(() => undefined);
  if (current !== content) await writeFile(file, content);
}
