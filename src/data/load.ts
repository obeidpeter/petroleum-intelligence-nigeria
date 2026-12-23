import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import type { Data } from './schema.ts';
import { DataError, describeProblem, validate, type DataFiles, type Problem } from './validate.ts';

/** Reads every file in a folder laid out like data/. Names that start with a dot are skipped. */
export async function readFolder(
  folder: string,
): Promise<{ files: DataFiles; problems: Problem[] }> {
  const paths = (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => !entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
  const problems: Problem[] = [];
  const files: DataFiles = {};
  for (const path of paths)
    try {
      files[path] = JSON.parse(await readFile(join(folder, path), 'utf8'));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      problems.push({ file: path, field: '', message: `is not valid JSON: ${error.message}` });
    }
  return { files, problems };
}

/** Reads data/ without checking its content. Throws a DataError when a file is not JSON. */
export async function readDataFiles(folder: string): Promise<DataFiles> {
  const { files, problems } = await readFolder(folder);
  if (problems.length) throw new DataError(problems.map(describeProblem));
  return files;
}

/** Reads and checks data/. Throws a DataError that lists every problem. */
export const loadData = async (folder: string): Promise<Data> =>
  validate(await readDataFiles(folder));
