import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import { publicDataset, siteData } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';
import { DataError, describeProblem } from '../../src/data/validate.ts';
import { date } from '../../src/data/schema.ts';
import type { ClientFiles } from '../../src/shared/rendering.ts';
import { checkExtractors } from './extractors.ts';
import { writeExamples } from './examples.ts';
import { listIslands, makeIndexes, writeIndexes } from './indexes.ts';
import { writeWords } from './words.ts';
import { FileCollection } from './static-files.ts';

export const root = fileURLToPath(new URL('../../', import.meta.url));

export interface BuildOptions {
  /** Receives server/index.js and .openai/hosting.json: everything needed to publish. */
  outDir: string;
  /** Receives the source maps, which are never published. */
  mapsDir: string;
  dataDir?: string;
  /** For tests: a folder of the project with more pages, which join the ones in src/web/pages. */
  extraPages?: string | undefined;
  /** For tests: the day that the pages show, whatever the clock says. */
  today?: string | undefined;
}

export interface Size {
  name: string;
  bytes: number;
  gzip: number;
}

const measure = (name: string, content: Uint8Array): Size => ({
  name,
  bytes: content.length,
  gzip: gzipSync(content, { level: 9 }).length,
});

/** Builds the site. Deletes the old output first, so a failed build leaves nothing to publish. */
export async function build({
  outDir,
  mapsDir,
  dataDir = join(root, 'data'),
  extraPages,
  today,
}: BuildOptions) {
  await rm(outDir, { recursive: true, force: true });
  await rm(mapsDir, { recursive: true, force: true });

  const manifest = await readFile(join(root, '.openai/hosting.json'), 'utf8');
  JSON.parse(manifest); // Stops the build if the file is broken.
  if (today !== undefined && !date.safeParse(today).success)
    throw new Error(`"${today}" is not a date (YYYY-MM-DD)`);
  const data = await loadData(dataDir);
  const unknown = checkExtractors(data.releases, root);
  if (unknown.length) throw new DataError(unknown.map(describeProblem));
  await writeIndexes(root);
  await writeWords(root);
  await writeExamples(root);
  const lists = await testLists(extraPages);

  const client = await bundleClient(lists, extraPages);
  const files = new FileCollection();
  for (const asset of client.assets) files.add(asset.name, asset.content, { hashedPath: true });
  files.add('/data/public.json', Buffer.from(JSON.stringify(publicDataset(data))));
  files.add('/data/nigeria-adm1.geojson', Buffer.from(JSON.stringify(data.boundaries)));
  // Loaded only now, because it imports the list of publications that writeIndexes() has written.
  const { publishFiles } = await importModule<typeof import('../../src/data/publish/publish.ts')>(
    'src/data/publish/publish.ts',
  );
  for (const [path, content] of publishFiles(siteData(data))) files.add(path, Buffer.from(content));
  await files.addFolder(join(root, 'public'));

  const js = (contents: string): esbuild.OnLoadResult => ({ contents, loader: 'js' });
  const worker = await bundleWorker({
    ...lists,
    // Read as text, which is several times faster than reading it as code.
    'virtual:site-data': js(
      `export default JSON.parse(${JSON.stringify(JSON.stringify(siteData(data)))});`,
    ),
    'virtual:static-files': js(files.toModule()),
    'virtual:client': js(`export default ${JSON.stringify(client.names)};`),
    'virtual:today': js(`export default ${JSON.stringify(today)};`),
    'virtual:version': js(`export default "${versionPlaceholder}";`),
  });

  const write = async (path: string, content: string | Uint8Array) => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  };
  for (const map of [...client.maps, worker.map])
    await write(join(mapsDir, basename(map.name)), map.content);
  await write(join(outDir, 'server/index.js'), worker.code);
  await write(join(outDir, '.openai/hosting.json'), manifest);

  return {
    series: data.series.length,
    assets: data.assets.length,
    sizes: [
      ...client.assets.map((asset) => measure(asset.name, asset.content)),
      measure('server/index.js', worker.code),
    ],
  };
}

/** Modules without a file, or with other content than their file, by name or path. */
type Modules = Record<string, esbuild.OnLoadResult>;

/** The generated lists with the pages for tests in them. The files stay as they are. */
async function testLists(extraPages: string | undefined): Promise<Modules> {
  if (!extraPages) return {};
  const lists = await makeIndexes(root, extraPages);
  return Object.fromEntries(
    [...lists].map(([path, contents]) => [
      join(root, path),
      { contents, loader: 'ts', resolveDir: dirname(join(root, path)) },
    ]),
  );
}

const generated = (modules: Modules): esbuild.Plugin => ({
  name: 'generated-modules',
  setup({ onResolve, onLoad }) {
    onResolve({ filter: /^virtual:/ }, ({ path }) =>
      path in modules
        ? { path, namespace: 'virtual' }
        : { errors: [{ text: `The build generates no module named ${path}` }] },
    );
    onLoad({ filter: /.*/, namespace: 'virtual' }, ({ path }) => modules[path]);
    onLoad({ filter: /\.gen\.ts$/ }, ({ path }) => modules[path]);
  },
});

interface OutputFile {
  /** Its path on the site. */
  name: string;
  content: Buffer;
}

/** Runs esbuild without writing files. A warning stops the build like an error does. */
async function bundle(options: Omit<esbuild.BuildOptions, 'metafile' | 'write'>) {
  const result = await esbuild.build({
    absWorkingDir: root,
    // File names depend on the paths of packages. These stay the same when node_modules is a link.
    preserveSymlinks: true,
    bundle: true,
    format: 'esm',
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'none',
    sourcemap: 'external',
    logLevel: 'silent',
    ...options,
    metafile: true,
    write: false,
  });
  if (result.warnings.length) {
    const messages = await esbuild.formatMessages(result.warnings, { kind: 'warning' });
    throw new Error(messages.join('\n'));
  }
  const all = result.outputFiles.map((file) => ({
    name: '/' + file.path.slice(root.length),
    content: Buffer.from(file.contents),
  }));
  return {
    outputs: result.metafile.outputs,
    maps: all.filter((file) => file.name.endsWith('.map')),
    files: all.filter((file) => !file.name.endsWith('.map')),
  };
}

/**
 * esbuild rewrites newer syntax for these. It adds no missing functions; src/web/tsconfig.json and
 * eslint.config.js refuse those.
 */
const oldestBrowsers = ['chrome93', 'edge93', 'firefox92', 'safari15.4'];

async function bundleClient(
  lists: Modules,
  extraPages: string | undefined,
): Promise<{ assets: OutputFile[]; maps: OutputFile[]; names: ClientFiles }> {
  const options = {
    outdir: 'assets',
    entryNames: '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    platform: 'browser',
    target: oldestBrowsers,
    minify: true,
  } as const;
  const main = 'src/web/client/main.ts';
  // Each island becomes a file of its own, because main.ts imports it with a call.
  const scripts = await bundle({
    ...options,
    entryPoints: { app: main },
    splitting: true,
    plugins: [generated(lists)],
  });
  // An ordinary script, because the browser runs a module only after the page has been read.
  const firstPaint = await bundle({
    ...options,
    entryPoints: { 'first-paint': 'src/web/client/first-paint.ts' },
    format: 'iife',
  });
  const { shared, pages } = await listStyles(extraPages);
  const sheets = { styles: shared, ...pages };
  const styles = await bundle({
    ...options,
    entryPoints: Object.fromEntries(
      Object.keys(sheets).map((name) => [name, `virtual:styles/${name}`]),
    ),
    plugins: [
      generated(
        Object.fromEntries(
          Object.entries(sheets).map(([name, paths]) => [
            `virtual:styles/${name}`,
            {
              contents: paths.map((path) => `@import "./${path}";`).join('\n'),
              loader: 'css',
              resolveDir: root,
            },
          ]),
        ),
      ),
    ],
  });
  const sheetOf = (name: string) => {
    const found = Object.entries(styles.outputs).find(
      ([path, { entryPoint }]) =>
        path.endsWith('.css') && entryPoint === `virtual:virtual:styles/${name}`,
    );
    if (!found) throw new Error(`esbuild wrote no styles for ${name}`);
    return `/${found[0]}`;
  };

  const outputOf = (source: string) => {
    const found = Object.entries(scripts.outputs).find(
      ([, { entryPoint }]) => entryPoint === source,
    );
    if (!found) throw new Error(`esbuild wrote no file for ${source}`);
    return found[0];
  };
  /** The file and everything that it imports at once, itself first. */
  const withImports = (path: string, known = new Set<string>()): Set<string> => {
    if (known.has(path)) return known;
    known.add(path);
    for (const { path: next, kind } of scripts.outputs[path]?.imports ?? [])
      if (kind === 'import-statement') withImports(next, known);
    return known;
  };
  const onEachPage = withImports(outputOf(main));
  const islands = (await listIslands(root, extraPages)).map(({ name, file }) => {
    const needed = [
      ...withImports(outputOf(file)),
      ...withImports(outputOf('src/web/client/draw.tsx')),
    ];
    return [name, unique(needed.filter((path) => !onEachPage.has(path)))] as const;
  });

  const parts = [firstPaint, styles, scripts];
  const only = ({ files: [file] }: { files: OutputFile[] }) => file?.name ?? '';
  return {
    assets: parts.flatMap(({ files }) => files),
    maps: parts.flatMap(({ maps }) => maps),
    names: {
      firstPaint: only(firstPaint),
      styles: sheetOf('styles'),
      pageStyles: Object.fromEntries(Object.keys(pages).map((name) => [name, sheetOf(name)])),
      main: unique(onEachPage),
      islands: Object.fromEntries(islands),
    },
  };
}

const unique = (paths: Iterable<string>) => [...new Set(paths)].map((path) => `/${path}`);

/**
 * Every file of styles, in the order of the finished sheets. A component does not import its styles:
 * the order follows from the folders, and every class starts with the name of its file. Each page
 * loads the shared sheet and then the one of its own folder.
 */
export async function listStyles(extraPages?: string): Promise<{
  shared: string[];
  /** By the name of the folder. A page without styles of its own is not here. */
  pages: Record<string, string[]>;
}> {
  const stylesIn = async (folder: string) =>
    (await readdir(join(root, folder), { recursive: true }))
      .map((path) => path.replaceAll('\\', '/'))
      .filter((path) => path.endsWith('.css'))
      .sort();
  const shared = ['src/web/styles/tokens.css', 'src/web/styles/base.css'];
  for (const folder of ['src/web/components', 'src/web/shell'])
    shared.push(...(await stylesIn(folder)).map((path) => `${folder}/${path}`));
  const pages: Record<string, string[]> = {};
  for (const folder of ['src/web/pages', ...(extraPages ? [extraPages] : [])])
    for (const path of await stylesIn(folder))
      (pages[path.slice(0, path.indexOf('/'))] ??= []).push(`${folder}/${path}`);
  return { shared, pages };
}

/**
 * Bundles a module and loads it into Node, which cannot read TSX. It is loaded afresh each time, so
 * the dev server sees a change.
 */
export async function importModule<T>(entryPoint: string, extraPages?: string): Promise<T> {
  const { files } = await bundle({
    entryPoints: [entryPoint],
    outdir: 'module',
    platform: 'node',
    sourcemap: false,
    plugins: [generated(await testLists(extraPages))],
  });
  const code = files[0]?.content.toString('base64');
  return (await import(`data:text/javascript;base64,${code}`)) as T;
}

/** Stands in for the version until the rest of the worker is known. It has the same length. */
const versionPlaceholder = '@@@version@@';

/**
 * Puts a short hash of the worker into the worker. It covers the code, the pages and the data, and
 * no date or commit, so building the same files again gives the same version.
 */
function stampVersion(worker: Buffer): Buffer {
  const parts = worker.toString('utf8').split(versionPlaceholder);
  if (parts.length !== 2) throw new Error('The worker must contain the version placeholder once');
  const version = createHash('sha256').update(worker).digest('hex').slice(0, 12);
  return Buffer.from(parts.join(version));
}

async function bundleWorker(modules: Modules) {
  const { outputs, maps, files } = await bundle({
    entryPoints: { index: 'src/worker/index.ts' },
    outdir: 'server',
    platform: 'neutral',
    // Keep the worker small. Resolve minified function names with the private source map.
    minify: true,
    keepNames: false,
    // Most of the file is text for browsers. Reading it at the start is faster as plain strings of
    // one byte for each character than as templates, which are read twice.
    charset: 'ascii',
    supported: { 'template-literal': false },
    plugins: [generated(modules)],
  });
  const [code, map] = [files[0], maps[0]];
  if (!code || !map || files.length !== 1) throw new Error('The worker must be one file');
  const imports = Object.values(outputs).flatMap((output) => output.imports);
  if (imports.length)
    throw new Error(`The worker still imports ${imports.map((item) => item.path).join(', ')}`);
  return { code: stampVersion(code.content), map };
}
