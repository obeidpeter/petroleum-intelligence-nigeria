import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import { publicDataset, siteData } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';
import { DataError, describeProblem } from '../../src/data/validate.ts';
import { notFoundPage } from '../../src/worker/static-files.ts';
import { checkExtractors } from './extractors.ts';
import { writeIndexes } from './indexes.ts';
import { writeWords } from './words.ts';
import { FileCollection } from './static-files.ts';

export const root = fileURLToPath(new URL('../../', import.meta.url));

export interface BuildOptions {
  /** Receives server/index.js and .openai/hosting.json: everything needed to publish. */
  outDir: string;
  /** Receives the source maps, which are never published. */
  mapsDir: string;
  dataDir?: string;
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
export async function build({ outDir, mapsDir, dataDir = join(root, 'data') }: BuildOptions) {
  await rm(outDir, { recursive: true, force: true });
  await rm(mapsDir, { recursive: true, force: true });

  const manifest = await readFile(join(root, '.openai/hosting.json'), 'utf8');
  JSON.parse(manifest); // Stops the build if the file is broken.
  const data = await loadData(dataDir);
  const unknown = checkExtractors(data.releases, root);
  if (unknown.length) throw new DataError(unknown.map(describeProblem));
  await writeIndexes(root);
  await writeWords(root);

  const client = await bundleClient();
  const files = new FileCollection();
  files.add('/', await homePage(client.names), { name: 'index.html' });
  files.add(notFoundPage, await fillTemplate('not-found.html', { styles: client.names.styles }));
  for (const asset of client.assets) files.add(asset.name, asset.content, { hashedPath: true });
  files.add('/data/public.json', Buffer.from(JSON.stringify(publicDataset(data))));
  files.add('/data/nigeria-adm1.geojson', Buffer.from(JSON.stringify(data.boundaries)));
  // Loaded only now, because it imports the list of publications that writeIndexes() has written.
  const { publishFiles } = await importWebModule<
    typeof import('../../src/data/publish/publish.ts')
  >('src/data/publish/publish.ts');
  for (const [path, content] of publishFiles(siteData(data))) files.add(path, Buffer.from(content));
  await files.addFolder(join(root, 'public'));

  const worker = await bundleWorker({
    // Takes no space in the worker until something imports it.
    'virtual:site-data': { contents: JSON.stringify(siteData(data)), loader: 'json' },
    'virtual:static-files': { contents: files.toModule(), loader: 'js' },
    'virtual:version': { contents: `export default "${versionPlaceholder}"`, loader: 'js' },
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

async function bundleClient() {
  const entryPoint = 'src/web/main.tsx';
  const { outputs, maps, files } = await bundle({
    entryPoints: { app: entryPoint },
    outdir: 'assets',
    entryNames: '[name]-[hash]',
    platform: 'browser',
    target: oldestBrowsers,
    minify: true,
  });
  const main = Object.entries(outputs).find(([, output]) => output.entryPoint === entryPoint);
  // The styles are collected from the components that import them.
  if (!main?.[1].cssBundle) throw new Error(`esbuild wrote no script or styles for ${entryPoint}`);
  return {
    assets: files,
    maps,
    names: { script: `/${main[0]}`, styles: `/${main[1].cssBundle}` },
  };
}

/**
 * Bundles a module and loads it into Node, which cannot read TSX or import styles. It is loaded
 * afresh each time, so the dev server sees a change.
 */
export async function importWebModule<T>(entryPoint: string): Promise<T> {
  const { files } = await bundle({
    entryPoints: [entryPoint],
    outdir: 'web-module',
    platform: 'node',
    loader: { '.css': 'empty' },
    sourcemap: false,
  });
  const code = files[0]?.content.toString('base64');
  return (await import(`data:text/javascript;base64,${code}`)) as T;
}

async function homePage(names: { script: string; styles: string }): Promise<Buffer> {
  const { default: renderFrame } = await importWebModule<{ default: () => string }>(
    'src/web/prerender.tsx',
  );
  return fillTemplate('index.html', { ...names, app: renderFrame() });
}

/** Fills in the hashed file names and other values of a page in src/web/. */
async function fillTemplate(name: string, values: Record<string, string>): Promise<Buffer> {
  const template = await readFile(join(root, 'src/web', name), 'utf8');
  const used = new Set<string>();
  const page = template.replace(/\{\{(\w+)\}\}/g, (placeholder, key: string) => {
    const value = values[key];
    if (!value) throw new Error(`src/web/${name}: unknown placeholder ${placeholder}`);
    used.add(key);
    return value;
  });
  for (const key of Object.keys(values))
    if (!used.has(key)) throw new Error(`src/web/${name} does not use {{${key}}}`);
  return Buffer.from(page);
}

/** Stands in for the version until the rest of the worker is known. It has the same length. */
const versionPlaceholder = '@@@version@@';

/**
 * Puts a short hash of the worker into the worker. It covers the code, the page and the data, and
 * no date or commit, so building the same files again gives the same version.
 */
function stampVersion(worker: Buffer): Buffer {
  const parts = worker.toString('utf8').split(versionPlaceholder);
  if (parts.length !== 2) throw new Error('The worker must contain the version placeholder once');
  const version = createHash('sha256').update(worker).digest('hex').slice(0, 12);
  return Buffer.from(parts.join(version));
}

async function bundleWorker(modules: Record<string, esbuild.OnLoadResult>) {
  const { outputs, maps, files } = await bundle({
    entryPoints: { index: 'src/worker/index.ts' },
    outdir: 'server',
    platform: 'neutral',
    // The code has short names. Each function keeps its own one for the host's error logs.
    minify: true,
    keepNames: true,
    plugins: [
      {
        name: 'virtual-modules',
        setup({ onResolve, onLoad }) {
          onResolve({ filter: /^virtual:/ }, ({ path }) =>
            path in modules
              ? { path, namespace: 'virtual' }
              : { errors: [{ text: `The build generates no module named ${path}` }] },
          );
          onLoad({ filter: /.*/, namespace: 'virtual' }, ({ path }) => modules[path]);
        },
      },
    ],
  });
  const [code, map] = [files[0], maps[0]];
  if (!code || !map || files.length !== 1) throw new Error('The worker must be one file');
  const imports = Object.values(outputs).flatMap((output) => output.imports);
  if (imports.length)
    throw new Error(`The worker still imports ${imports.map((item) => item.path).join(', ')}`);
  return { code: stampVersion(code.content), map };
}
