// Adds reviewed figures to data/ and prints what changed. README.md shows the file it reads.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseJson } from '../src/data/load.ts';
import { DataError } from '../src/data/validate.ts';
import { root } from './lib/bundle.ts';
import { describeImport, importObservations } from './lib/import.ts';

/** Returns the text of the reviewed file, or nothing after saying why it cannot be read. */
async function readReviewed(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    console.error(
      `Cannot read ${file}${code === 'ENOENT' ? ': there is no such file' : ` (${code})`}`,
    );
    return undefined;
  }
}

const [path, ...others] = process.argv.slice(2);
if (!path || others.length) {
  console.error('Usage: npm run import -- reviewed-observations.json');
  process.exitCode = 2;
} else {
  // npm starts scripts in the project folder and keeps the folder it was called from here.
  const text = await readReviewed(resolve(process.env['INIT_CWD'] ?? '.', path));
  try {
    if (text === undefined) process.exitCode = 1;
    else console.log(describeImport(await importObservations(join(root, 'data'), parseJson(text))));
  } catch (error) {
    if (error instanceof DataError || error instanceof SyntaxError) console.error(error.message);
    else console.error(error);
    process.exitCode = 1;
  }
  if (process.exitCode) console.error('\nNothing was imported.');
}
