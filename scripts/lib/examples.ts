import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const corpus = 'scripts/understanding/corpus.txt';
const trainer = 'scripts/understanding/train.py';
const target = 'src/worker/understanding/examples.gen.ts';

/**
 * The examples of the training corpus by request type, read as train.py reads them. "reject" is
 * left out: the worker never acts on it.
 */
export function readExamples(text: string): Record<string, string[]> {
  const found: Record<string, string[]> = {};
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const at = line.indexOf(': ');
    if (at < 0) throw new Error(`${corpus}: "${line.slice(0, 40)}" has no request type`);
    const label = line.slice(0, at);
    if (label !== 'reject') (found[label] ??= []).push(...line.slice(at + 2).split('|'));
  }
  return found;
}

/** A list of phrases in train.py, such as the ones it puts before every example. */
export function readPhrases(python: string, name: string): string[] {
  const list = new RegExp(`^${name} = \\[([^\\]]*)\\]`, 'm').exec(python)?.[1];
  if (list === undefined) throw new Error(`${trainer}: the list "${name}" was not found`);
  return [...new Set(Array.from(list.matchAll(/'([^']*)'/g), ([, phrase]) => phrase ?? ''))].filter(
    Boolean,
  );
}

const isPlain = (text: string) => /^[a-z0-9]+(?: [a-z0-9]+)*$/.test(text);

/** Writes the examples for the worker, which checks a proposed reading against them. */
export async function writeExamples(root: string): Promise<void> {
  const examples = readExamples(await readFile(join(root, corpus), 'utf8'));
  const python = await readFile(join(root, trainer), 'utf8');
  const leadIns = readPhrases(python, 'prefixes');
  const tails = readPhrases(python, 'suffixes');
  const odd = [...Object.values(examples).flat(), ...leadIns, ...tails].find(
    (text) => !isPlain(text),
  );
  if (odd) throw new Error(`"${odd}" is not words in small letters with one space between`);
  // The same slot names and verbs occur in hundreds of examples. Store
  // words once without removing examples or changing model vocabulary.
  // The short codes cover the common words, the rest use ~ plus two digits.
  const counts = new Map<string, number>();
  for (const phrase of Object.values(examples).flat())
    for (const word of phrase.split(' ')) counts.set(word, (counts.get(word) ?? 0) + 1);
  const words = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);
  if (words.length > 36 ** 2) throw new Error('The example dictionary needs wider codes');
  const codes = new Map(
    words.map((word, i) => [word, i < 36 ? i.toString(36) : '~' + i.toString(36)]),
  );
  const pack = (phrase: string) =>
    phrase
      .split(' ')
      .map((w) => codes.get(w)!)
      .join('');
  const content = [
    `// Written by scripts/generate.ts from ${corpus} and ${trainer}. Do not edit it.`,
    "const words = '" + words.join(' ') + "'.split(' ');",
    "const unpack=(s:string)=>s.split('|').map(line=>line.match(/~..|./g)!.map(c=>words[parseInt(c.replace('~',''),36)]).join(' ')).join('|');",
    'export const examples: Readonly<Record<string, string>> = {',
    ...Object.entries(examples).map(
      ([label, own]) => `  ${label}: unpack('${own.map(pack).join('|')}'),`,
    ),
    '};',
    '/** What the training puts before any example, and after it. */',
    `export const leadIns = '${leadIns.join('|')}';`,
    `export const tails = '${tails.join('|')}';`,
    '',
  ].join('\n');
  // An unchanged file is left alone. Otherwise the dev server would see a change and rebuild.
  const file = join(root, target);
  const current = await readFile(file, 'utf8').catch(() => undefined);
  if (current !== content) await writeFile(file, content);
}
