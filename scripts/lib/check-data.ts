import { isDeepStrictEqual } from 'node:util';
import { readFolder } from '../../src/data/load.ts';
import type { Data } from '../../src/data/schema.ts';
import { check, type DataFiles, type Problem } from '../../src/data/validate.ts';
import type { Entity } from '../../src/shared/types.ts';
import { root } from './bundle.ts';
import { checkExtractors } from './extractors.ts';

export interface Folder {
  /** What the problems call the folder. */
  name: string;
  path: string;
}

export interface Findings {
  /** Present when there are no problems. */
  data?: Data;
  problems: Problem[];
  warnings: Problem[];
  /** Files of data/ that a draft replaces. */
  replaced: string[];
}

/**
 * Checks data/, or data/ together with draft folders of the same layout. A file in a draft takes the
 * place of the same file in data/. A draft may hold sources and fee rows that nothing uses yet.
 */
export async function checkFolders(base: Folder, drafts: readonly Folder[]): Promise<Findings> {
  const files: DataFiles = {};
  const owners = new Map<string, Folder>();
  const problems: Problem[] = [];
  const replaced: string[] = [];

  for (const folder of [base, ...drafts]) {
    const read = await readFolder(folder.path);
    problems.push(
      ...read.problems.map((problem) => ({ ...problem, file: `${folder.name}/${problem.file}` })),
    );
    for (const [path, content] of Object.entries(read.files)) {
      const owner = owners.get(path);
      if (owner === base) replaced.push(`${base.name}/${path}`);
      else if (owner && !isDeepStrictEqual(files[path], content))
        problems.push({
          file: `${folder.name}/${path}`,
          field: '',
          message: `differs from the same file in ${owner.name}; keep one of them`,
        });
      files[path] = content;
      owners.set(path, folder);
    }
  }

  const locate = (problem: Problem): Problem => ({
    ...problem,
    file: `${(owners.get(problem.file) ?? base).name}/${problem.file}`,
  });
  const found = check(files);
  const releases = Object.entries(files).flatMap(([path, content]) =>
    path.startsWith('releases/') ? [content as Partial<Entity.Release>] : [],
  );
  problems.push(...[...found.problems, ...checkExtractors(releases, root)].map(locate));
  const unused = found.unused.map(locate);
  if (!drafts.length) problems.push(...unused.splice(0));
  return {
    ...(found.data && !problems.length ? { data: found.data } : {}),
    problems,
    warnings: unused,
    replaced,
  };
}
