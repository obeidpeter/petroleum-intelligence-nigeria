import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pack } from '../../src/shared/packed-words.ts';

const list = 'src/assistant/lexicon/common-words.txt';

/** The lists of the file, by the word after "#" that opens each. Other lines with # are comments. */
export const readWords = (text: string): Record<string, string[]> =>
  Object.fromEntries(
    Array.from(text.matchAll(/^# ([a-z]+): ([^]*?)(?=^# [a-z]+: |(?![^]))/gm), ([, name, own]) => [
      name,
      `# ${own}`.replace(/^#.*$/gm, '').split(/\s+/).filter(Boolean),
    ]),
  );

/** Writes the lists of ordinary words in the short form that the worker carries. */
export async function writeWords(root: string): Promise<void> {
  const lists = Object.entries(readWords(await readFile(join(root, list), 'utf8')));
  const all = lists.flatMap(([, words]) => words);
  const odd = all.find((word, at) => !/^[a-z]{3,}$/.test(word) || all.indexOf(word) < at);
  if (odd) throw new Error(`${list}: "${odd}" stands there twice, or is no word in small letters`);
  const content = [
    '// Written by scripts/generate.ts from common-words.txt. Do not edit it.',
    ...lists.map(([name, words]) => `export const ${name} = '${pack(words)}';`),
    '',
  ].join('\n');
  // An unchanged file is left alone. Otherwise the dev server would see a change and rebuild.
  const file = join(root, list.replace(/txt$/, 'gen.ts'));
  const current = await readFile(file, 'utf8').catch(() => undefined);
  if (current !== content) await writeFile(file, content);
}
