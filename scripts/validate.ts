// Checks data/ and prints how many records it holds, or every problem with its file and field.
//
//   npm run validate -- [--with <folder>]... [--only <text>]
//
// --with adds a folder of drafts laid out like data/. Sources and fee rows that nothing uses are
// then warnings. --only shows the files whose path contains the text, and ignores the others.
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { folders, lists } from '../src/data/schema.ts';
import { describeProblem, type Problem } from '../src/data/validate.ts';
import { root } from './lib/bundle.ts';
import { checkFolders, type Folder } from './lib/check-data.ts';

const usage = 'Usage: npm run validate -- [--with <folder>]... [--only <text>]';
const shownWarnings = 20;

const readOptions = () => {
  try {
    return parseArgs({
      options: { with: { type: 'string', multiple: true }, only: { type: 'string' } },
    }).values;
  } catch (error) {
    console.error(`${(error as Error).message}\n${usage}`);
    return process.exit(2);
  }
};

const { with: drafts = [], only } = readOptions();
/** npm runs scripts from the root of the repository, so it notes where the command was given. */
const startedIn = process.env['INIT_CWD'] ?? process.cwd();
const toFolder = (name: string): Folder => ({
  name: name.replace(/\/+$/, ''),
  path: resolve(startedIn, name),
});

const { data, ...found } = await checkFolders(
  { name: 'data', path: join(root, 'data') },
  drafts.map(toFolder),
).catch((error: NodeJS.ErrnoException) => {
  if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  console.error(`There is no folder ${error.path}\n${usage}`);
  return process.exit(2);
});

const isShown = ({ file }: Problem) =>
  only === undefined || file.toLowerCase().includes(only.toLowerCase());
const problems = found.problems.filter(isShown);
const warnings = found.warnings.filter(isShown);
const list = (items: Problem[]) => items.map((item) => `  - ${describeProblem(item)}`).join('\n');
const count = (items: unknown[], noun: string) =>
  `${items.length} ${noun}${items.length === 1 ? '' : 's'}`;

if (data && only === undefined) {
  const names = [...Object.keys(folders), ...Object.keys(lists)] as (keyof typeof folders)[];
  for (const name of names)
    if (data[name].length)
      console.log(`${name.padEnd(10)}${String(data[name].length).padStart(5)}`);
  console.log();
}
if (found.replaced.length) console.log(`Drafts replace ${found.replaced.join(', ')}\n`);
if (warnings.length) {
  const hidden = warnings.length - shownWarnings;
  console.log(`${count(warnings, 'warning')}:\n${list(warnings.slice(0, shownWarnings))}`);
  if (hidden > 0) console.log(`  and ${hidden} more`);
  console.log();
}

if (problems.length) {
  console.error(`${count(problems, 'problem')}:\n${list(problems)}`);
  process.exitCode = 1;
} else console.log(only === undefined ? 'The data is valid.' : `No problems in "${only}".`);
const elsewhere = found.problems.length - problems.length;
if (elsewhere) console.log(`\nOther files have ${elsewhere} problem${elsewhere === 1 ? '' : 's'}.`);
