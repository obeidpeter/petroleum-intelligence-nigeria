// Reads a publisher's file, compares it with data/ and prints what would change. docs/refresh.md
// explains each step. The files are read from disk: this command makes no requests.
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { DataError } from '../src/data/validate.ts';
import { LayoutError, type Extractor } from './ingest/extractor.ts';
import index from './ingest/index.gen.ts';
import { root } from './lib/bundle.ts';
import { ingest } from './lib/ingest.ts';
import { describeIngest } from './lib/ingest-report.ts';
import { InputError, readInputFile } from './lib/input-files.ts';

const extractors: Record<string, Extractor> = index;
const usage = `Usage: npm run ingest -- <extractor> <file> [<file>...] [options]

  --url <address>      the https address of a new file. Repeat it for each new file, in order
  --retrieved <date>   the day the new files were downloaded (YYYY-MM-DD)
  --reason <text>      why published figures change. Readers see it
  --note <text>        "<series> <month>: <text>", to explain an unusual figure. Repeatable
  --write              change data/. Without it, the command only shows what would change

Extractors:
${
  Object.entries(extractors)
    .map(([id, { title }]) => `  ${id.padEnd(20)} ${title}`)
    .join('\n') || '  none yet'
}`;

const stop = (message: string): never => {
  console.error(`${message}\n\n${usage}`);
  return process.exit(2);
};
const known = {
  url: { type: 'string', multiple: true },
  retrieved: { type: 'string' },
  reason: { type: 'string' },
  note: { type: 'string', multiple: true },
  write: { type: 'boolean' },
} as const;
const readOptions = () => {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: known });
    // Without the two dashes, npm takes the options for its own and passes on their values only.
    const isTaken = Object.keys(known).some((name) => process.env[`npm_config_${name}`]);
    if (isTaken || positionals.some((text) => /^https?:/.test(text)))
      throw new Error('Write -- before the extractor, or npm keeps the options for itself.');
    const notes = (values.note ?? []).map((note): [string, string] => {
      const [, figure = '', text = ''] = /^(\S+ \S+):\s*(.+)$/.exec(note.trim()) ?? [];
      if (!text) throw new Error(`--note "${note}" is not "<series> <month>: <text>"`);
      return [figure, text];
    });
    const [id, ...paths] = positionals;
    if (!id || !paths.length) throw new Error('Name an extractor and at least one file.');
    const extractor = Object.hasOwn(extractors, id) ? extractors[id] : undefined;
    if (!extractor) throw new Error(`There is no extractor "${id}".`);
    return { ...values, id, extractor, paths, notes: new Map(notes) };
  } catch (error) {
    return stop((error as Error).message);
  }
};

const { paths, ...options } = readOptions();
try {
  const files = await Promise.all(
    // npm starts scripts in the project folder and keeps the folder it was called from here.
    paths.map((path) => readInputFile(resolve(process.env['INIT_CWD'] ?? '.', path))),
  );
  const today = new Date().toISOString().slice(0, 10);
  const { url: urls, ...others } = options;
  const result = await ingest({ ...others, folder: join(root, 'data'), files, urls, today });
  console.log(describeIngest(result));
  if (result.problems.length) process.exitCode = 1;
} catch (error) {
  const isExpected =
    error instanceof LayoutError ||
    error instanceof InputError ||
    error instanceof DataError ||
    Object.hasOwn(Object(error), 'path');
  console.error(isExpected ? (error as Error).message : error);
  if (error instanceof LayoutError)
    console.error(
      'If this is the right file, the publisher may have changed its layout; docs/refresh.md says what to do.',
    );
  console.error('\nNothing was written.');
  process.exitCode = 1;
}
