import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import type { Data } from './schema.ts';
import { DataError, validate, type DataFiles } from './validate.ts';

/** Reads every file in data/ without checking its content. Names that start with a dot are skipped. */
export async function readDataFiles(folder: string): Promise<DataFiles> {
  const paths = (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => !entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
  const problems: string[] = [];
  const files: DataFiles = {};
  for (const path of paths)
    try {
      files[path] = JSON.parse(await readFile(join(folder, path), 'utf8'));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      problems.push(`${path}: is not valid JSON: ${error.message}`);
    }
  if (problems.length) throw new DataError(problems);
  return files;
}

/** Reads and checks data/. Throws a DataError that lists every problem. */
export const loadData = async (folder: string): Promise<Data> =>
  validate(await readDataFiles(folder));
