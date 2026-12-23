import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import { publicDataset, siteData } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';
import { writeIndexes } from './indexes.ts';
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
  await writeIndexes(root);

  const client = await bundleClient();
  const files = new FileCollection();
  files.add('/', await homePage(client.names), 'index.html');
  for (const asset of client.assets) files.add(asset.name, asset.content);
  files.add('/data/nigeria-adm1.geojson', Buffer.from(JSON.stringify(data.boundaries)));
  await files.addFolder(join(root, 'public'));

  const worker = await bundleWorker({
    'virtual:dataset': { contents: JSON.stringify(publicDataset(data)), loader: 'json' },
    // Takes no space in the worker until something imports it.
    'virtual:site-data': { contents: JSON.stringify(siteData(data)), loader: 'json' },
    'virtual:static-files': { contents: files.toModule(), loader: 'js' },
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

async function bundleClient() {
  const { outputs, maps, files } = await bundle({
    entryPoints: { app: 'src/web/main.ts', styles: 'src/web/styles/index.css' },
    outdir: 'assets',
    entryNames: '[name]-[hash]',
    platform: 'browser',
    minify: true,
  });
  const nameOf = (entryPoint: string) => {
    const output = Object.entries(outputs).find(([, item]) => item.entryPoint === entryPoint);
    if (!output) throw new Error(`esbuild wrote no file for ${entryPoint}`);
    return '/' + output[0];
  };
  return {
    assets: files,
    maps,
    names: { script: nameOf('src/web/main.ts'), styles: nameOf('src/web/styles/index.css') },
  };
}

/** Puts the hashed file names into the page. */
async function homePage(names: Record<string, string>): Promise<Buffer> {
  const template = await readFile(join(root, 'src/web/index.html'), 'utf8');
  const page = template.replace(/\{\{(\w+)\}\}/g, (placeholder, key: string) => {
    const name = names[key];
    if (!name) throw new Error(`src/web/index.html: unknown placeholder ${placeholder}`);
    return name;
  });
  for (const [key, name] of Object.entries(names))
    if (!page.includes(name)) throw new Error(`src/web/index.html does not use {{${key}}}`);
  return Buffer.from(page);
}

async function bundleWorker(modules: Record<string, esbuild.OnLoadResult>) {
  const { outputs, maps, files } = await bundle({
    entryPoints: { index: 'src/worker/index.ts' },
    outdir: 'server',
    platform: 'neutral',
    // Function names stay readable in the host's error logs.
    minifySyntax: true,
    minifyWhitespace: true,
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
  return { code: code.content, map };
}
