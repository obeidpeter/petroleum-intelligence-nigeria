// Adds reviewed figures to data/ and prints what changed. README.md shows the file it reads.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { DataError } from '../src/data/validate.ts';
import { root } from './lib/bundle.ts';
import { describeImport, importObservations } from './lib/import.ts';

const [path, ...others] = process.argv.slice(2);
if (!path || others.length) {
  console.error('Usage: npm run import -- reviewed-observations.json');
  process.exitCode = 2;
} else
  try {
    // npm starts scripts in the project folder and keeps the folder it was called from here.
    const file = resolve(process.env['INIT_CWD'] ?? '.', path);
    const input: unknown = JSON.parse(await readFile(file, 'utf8'));
    console.log(describeImport(await importObservations(join(root, 'data'), input)));
  } catch (error) {
    if (error instanceof DataError || error instanceof SyntaxError) console.error(error.message);
    else console.error(error);
    console.error('\nNothing was imported.');
    process.exitCode = 1;
  }
