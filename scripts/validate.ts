// Checks data/ and prints how many records it holds, or every problem with its file and field.
import { join } from 'node:path';
import { loadData } from '../src/data/load.ts';
import { folders, lists } from '../src/data/schema.ts';
import { DataError } from '../src/data/validate.ts';
import { root } from './lib/bundle.ts';

try {
  const data = await loadData(join(root, 'data'));
  const names = [...Object.keys(folders), ...Object.keys(lists)] as (keyof typeof folders)[];
  for (const name of names)
    if (data[name].length)
      console.log(`${name.padEnd(10)}${String(data[name].length).padStart(5)}`);
  console.log('\nThe data is valid.');
} catch (error) {
  if (!(error instanceof DataError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
