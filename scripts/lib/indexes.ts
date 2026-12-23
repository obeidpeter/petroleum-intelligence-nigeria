import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { isId } from '../../src/shared/ids.ts';

/** In these folders every subfolder is one feature with an index.ts or index.tsx. */
export const featureFolders = [
  'src/web/pages',
  'src/assistant/intents',
  'src/assistant/taggers',
  'src/data/publish',
  'scripts/ingest',
];

const pages = 'src/web/pages';
const parts = 'src/web/client/parts';
const components = 'src/web/components';
/** The examples of the components. Only the page /gallery of test builds reads this list. */
const gallery = 'src/web/gallery';
/** What the worker draws, and what the browser loads when it needs it. */
const islandLists = {
  worker: 'src/web/islands.gen.ts',
  browser: 'src/web/client/islands.gen.ts',
};

interface Entry {
  name: string;
  /** Its path from the root of the project. */
  file: string;
}

/**
 * The content of every generated list, by its path from the root. `extraPages` is a folder with
 * more pages, for tests: it is read as if its subfolders were in src/web/pages.
 */
export async function makeIndexes(root: string, extraPages?: string): Promise<Map<string, string>> {
  const lists = new Map<string, string>();
  const pageFolders = [pages, ...(extraPages ? [extraPages] : [])];
  for (const folder of featureFolders) {
    const found = await Promise.all(
      (folder === pages ? pageFolders : [folder]).map((item) => listFeatures(root, item)),
    );
    lists.set(`${folder}/index.gen.ts`, writeList(folder, found.flat()));
  }
  lists.set(`${parts}/index.gen.ts`, writeList(parts, await listParts(root)));
  lists.set(`${gallery}/index.gen.ts`, writeList(gallery, await listExamples(root)));
  const islands = await listIslands(root, extraPages);
  lists.set(islandLists.worker, writeList(dirname(islandLists.worker), islands));
  lists.set(islandLists.browser, writeLoaders(dirname(islandLists.browser), islands));
  return lists;
}

/** Writes the lists. Git ignores them. */
export async function writeIndexes(root: string): Promise<void> {
  for (const [path, content] of await makeIndexes(root)) {
    // An unchanged file is left alone. Otherwise the dev server would see a change and rebuild.
    const file = join(root, path);
    const current = await readFile(file, 'utf8').catch(() => undefined);
    if (current === content) continue;
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}

async function listFeatures(root: string, folder: string): Promise<Entry[]> {
  const entries = await readFolder(join(root, folder));
  return entries
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => {
      if (!isId(name)) throw new Error(`${folder}/${name}: use lower-case words and hyphens`);
      const index = ['index.ts', 'index.tsx'].find((file) =>
        existsSync(join(root, folder, name, file)),
      );
      if (!index) throw new Error(`${folder}/${name} has no index.ts or index.tsx`);
      return { name, file: `${folder}/${name}/${index}` };
    });
}

/** Every .ts file in the folder is a part that runs on each page. */
async function listParts(root: string): Promise<Entry[]> {
  const entries = await readFolder(join(root, parts));
  return entries
    .filter((entry) => entry.isFile() && /\.ts$/.test(entry.name) && !/\.gen\.ts$/.test(entry.name))
    .map((entry) => ({ name: entry.name.slice(0, -3), file: `${parts}/${entry.name}` }));
}

/** "button" for components/button/button.gallery.tsx. */
async function listExamples(root: string): Promise<Entry[]> {
  const suffix = '.gallery.tsx';
  const paths = await readdir(join(root, components), { recursive: true }).catch(noFolder);
  return paths
    .map((path) => path.replaceAll('\\', '/'))
    .filter((path) => path.endsWith(suffix))
    .sort()
    .map((path) => ({ name: posix.basename(path, suffix), file: `${components}/${path}` }));
}

/** "explore/explorer" for explore/explorer.island.tsx, in any depth below the feature folder. */
export async function listIslands(root: string, extraPages?: string): Promise<Entry[]> {
  const suffix = '.island.tsx';
  const islands: Entry[] = [];
  const folders = [components, pages, ...(extraPages ? [extraPages] : [])];
  for (const folder of folders)
    for (const feature of await readFolder(join(root, folder))) {
      if (!feature.isDirectory()) continue;
      const files = await readdir(join(root, folder, feature.name), { recursive: true });
      for (const path of files.map((item) => item.replaceAll('\\', '/')).sort()) {
        if (!path.endsWith(suffix)) continue;
        const part = posix.basename(path, suffix);
        if (!isId(part))
          throw new Error(`${folder}/${feature.name}/${path}: use lower-case words and hyphens`);
        const name = `${feature.name}/${part}`;
        const file = `${folder}/${feature.name}/${path}`;
        const twin = islands.find((island) => island.name === name);
        if (twin) throw new Error(`${twin.file} and ${file} are both the island ${name}`);
        islands.push({ name, file });
      }
    }
  return islands;
}

const noFolder = (error: NodeJS.ErrnoException) => {
  if (error.code === 'ENOENT') return [];
  throw error;
};

const readFolder = async (path: string) => {
  const entries = await readdir(path, { withFileTypes: true }).catch(noFolder);
  return entries.toSorted((a, b) => (a.name < b.name ? -1 : 1));
};

const header = '// Written by scripts/generate.ts. Do not edit it.';

function pathFrom(folder: string, file: string): string {
  const path = posix.relative(folder, file);
  return path.startsWith('.') ? path : `./${path}`;
}

/** A module whose default export maps each name to the default export of its file. */
const writeList = (folder: string, entries: readonly Entry[]): string =>
  [
    header,
    ...entries.map(({ file }, index) => `import item${index} from '${pathFrom(folder, file)}';`),
    'export default {',
    ...entries.map(({ name }, index) => `  '${name}': item${index},`),
    '};',
    '',
  ].join('\n');

/** The same, with a function that loads the file. */
const writeLoaders = (folder: string, entries: readonly Entry[]): string =>
  [
    header,
    'export default {',
    ...entries.map(({ name, file }) => `  '${name}': () => import('${pathFrom(folder, file)}'),`),
    '};',
    '',
  ].join('\n');
