// Reads a publisher's file, compares it with data/ and prints what would change. docs/refresh.md
// explains each step. The files are read from disk: this command makes no requests.
import { readFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { DataError } from '../src/data/validate.ts';
import { LayoutError, type Extractor } from './ingest/extractor.ts';
import index from './ingest/index.gen.ts';
import { root } from './lib/bundle.ts';
import { ingest, toInputFile } from './lib/ingest.ts';
import { describeIngest } from './lib/ingest-report.ts';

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
const readOptions = () => {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        url: { type: 'string', multiple: true },
        retrieved: { type: 'string' },
        reason: { type: 'string' },
        note: { type: 'string', multiple: true },
        write: { type: 'boolean' },
      },
    });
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
    paths.map(async (path) =>
      toInputFile(basename(path), await readFile(resolve(process.env['INIT_CWD'] ?? '.', path))),
    ),
  );
  const today = new Date().toISOString().slice(0, 10);
  const { url: urls, ...others } = options;
  const result = await ingest({ ...others, folder: join(root, 'data'), files, urls, today });
  console.log(describeIngest(result));
  if (result.problems.length) process.exitCode = 1;
} catch (error) {
  const isExpected =
    error instanceof LayoutError ||
    error instanceof DataError ||
    Object.hasOwn(Object(error), 'path');
  console.error(isExpected ? (error as Error).message : error);
  console.error('\nNothing was written.');
  process.exitCode = 1;
}
