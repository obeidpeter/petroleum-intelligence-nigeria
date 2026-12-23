// Writes every component in every state into one HTML file that needs no server. The examples stand
// beside the components, in files named <component>.gallery.tsx.
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import * as esbuild from 'esbuild';
import { root } from './bundle.ts';

/** The oldest browsers that the site supports. */
const target = ['chrome93', 'edge93', 'firefox92', 'safari15.4'];

/** What the examples need of the scripts that run on every page. A part that is missing is left out. */
const parts = ['menu', 'theme-button', 'print-button', 'copy-buttons'];

async function bundle(
  contents: string,
  loader: 'tsx' | 'css',
  options: esbuild.BuildOptions,
): Promise<string> {
  const { outputFiles = [] } = await esbuild.build({
    stdin: { contents, loader, resolveDir: root },
    absWorkingDir: root,
    bundle: true,
    write: false,
    charset: 'utf8',
    logLevel: 'silent',
    target,
    ...options,
  });
  return outputFiles[0]?.text ?? '';
}

/** The files below a folder whose path ends in one of these, with their path from the project. */
async function filesIn(folder: string, ending: string): Promise<string[]> {
  const paths = await readdir(join(root, folder), { recursive: true });
  return paths
    .map((path) => `${folder}/${path.replaceAll('\\', '/')}`)
    .filter((path) => path.endsWith(ending))
    .sort();
}

/** The examples by the name of their component, in the order of the names. */
export async function listExamples(): Promise<{ id: string; path: string }[]> {
  const files = [
    ...(await filesIn('src/web/gallery', '.gallery.tsx')),
    ...(await filesIn('src/web/components', '.gallery.tsx')),
  ];
  return files.map((path) => ({ id: basename(path, '.gallery.tsx'), path }));
}

/** Folders of the client that this design replaces. They go when it goes. */
const replaced = new Set(['document-list', 'icon', 'page-header', 'route-cards']);

/** The styles of the new components, in the order of the site. */
export async function galleryStyles(): Promise<string[]> {
  const folders = await readdir(join(root, 'src/web/components'), { withFileTypes: true });
  const files = await Promise.all(
    folders
      .filter((entry) => entry.isDirectory() && !replaced.has(entry.name))
      .map(({ name }) => filesIn(`src/web/components/${name}`, `/${name}.css`)),
  );
  return [
    'src/web/styles/tokens.css',
    'src/web/styles/base.css',
    ...files.flat().sort(),
    ...(await filesIn('src/web/shell', '.css')),
  ];
}

/** The body of the sheet, as the worker would write it. */
export async function renderGallery(): Promise<string> {
  const examples = await listExamples();
  const code = await bundle(
    [
      `import { renderToString } from 'preact-render-to-string';`,
      `import { Gallery } from './src/web/gallery/gallery.tsx';`,
      ...examples.map(({ path }, index) => `import entry${index} from './${path}';`),
      `const entries = { ${examples.map(({ id }, index) => `'${id}': entry${index}`).join(', ')} };`,
      `export default renderToString(<Gallery entries={entries} />);`,
    ].join('\n'),
    'tsx',
    { platform: 'node', format: 'esm', jsx: 'automatic', jsxImportSource: 'preact' },
  );
  const address = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return ((await import(address)) as { default: string }).default;
}

export async function galleryPage(): Promise<string> {
  const known = new Set(
    (await filesIn('src/web/client/parts', '.ts')).map((path) => basename(path)),
  );
  const used = parts.filter((name) => known.has(`${name}.ts`));
  const [body, styles, firstPaint, script] = await Promise.all([
    renderGallery(),
    galleryStyles().then((files) =>
      bundle(
        [...files, 'src/web/gallery/gallery.css'].map((path) => `@import './${path}';`).join('\n'),
        'css',
        {},
      ),
    ),
    bundle(`import { applyTheme } from './src/web/client/theme.ts'; applyTheme();`, 'tsx', {
      format: 'iife',
    }),
    bundle(
      used
        .map(
          (name, index) =>
            `import start${index} from './src/web/client/parts/${name}.ts'; start${index}();`,
        )
        .join('\n'),
      'tsx',
      { format: 'iife' },
    ),
  ]);
  const icon = await readFile(join(root, 'public/favicon.svg'), 'utf8').catch(() => '');
  return [
    '<!doctype html>',
    '<html lang="en-NG" data-script>',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Components and their states</title>',
    icon && `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">`,
    `<script>${asScript(firstPaint)}</script>`,
    `<style>${styles}</style>`,
    '</head>',
    `<body>${body}<script>${asScript(script)}</script></body>`,
    '</html>',
  ].join('\n');
}

/** "</script>" inside a text of the script would end it. */
const asScript = (code: string) => code.replaceAll('</script', '<\\/script');

export const galleryFile = join(root, '.cache/gallery.html');
export const galleryFolder = dirname(galleryFile);
