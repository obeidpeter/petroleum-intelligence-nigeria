import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';
import { build, root } from '../../../scripts/lib/bundle.ts';
import type { WorkerModule } from '../../../scripts/lib/dev-server.ts';
import { readDataFiles } from '../../../src/data/load.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { reviewerFixture } from '../../../src/worker/reviewer-fixture.ts';
import { writeDataFiles } from '../../fixtures/data.ts';
import { grow } from '../../fixtures/grow.ts';

let folder: string, outDir: string, mapsDir: string;
before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'bundle-'));
  outDir = join(folder, 'out');
  mapsDir = join(folder, 'maps');
  await build({ outDir, mapsDir });
});
after(() => rm(folder, { recursive: true }));

test('the output is one worker without imports and the hosting file', async () => {
  const files = await readdir(outDir, { recursive: true, withFileTypes: true });
  assert.deepEqual(
    files
      .filter((file) => file.isFile())
      .map((file) => file.name)
      .toSorted(),
    ['hosting.json', 'index.js'],
  );
  assert.deepEqual(
    await readFile(join(outDir, '.openai/hosting.json')),
    await readFile(join(root, '.openai/hosting.json')),
  );
  const code = await readFile(join(outDir, 'server/index.js'), 'utf8');
  // A data address has no folder, so an import of a file or package would fail here.
  await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  assert.doesNotMatch(code, /sourceMappingURL/);
});

const loadWorker = async (folder: string) =>
  ((await import(pathToFileURL(join(folder, 'server/index.js')).href)) as { default: WorkerModule })
    .default;
const linked = (page: string) =>
  [...page.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].map(([, path = '']) => path);
const withoutHash = (path: string) => path.replace(/-[A-Z0-9]{8}\./, '.');

test('every file that a page names is served under a hashed name, with maps kept apart', async () => {
  const worker = await loadWorker(outDir);
  const get = (path: string) => worker.fetch(new Request('https://site.example' + path));
  const links = linked(await (await get('/about')).text());
  assert.deepEqual(links.map(withoutHash).slice(0, 3), [
    '/assets/first-paint.js',
    '/assets/styles.css',
    '/assets/about.css',
  ]);
  assert.ok(links.some((path) => /^\/assets\/app-[A-Z0-9]{8}\.js$/.test(path)));
  for (const link of links) {
    assert.match(link, /-[A-Z0-9]{8}\.(js|css)$/);
    assert.equal((await get(link)).status, 200);
    assert.equal((await get(link + '.map')).status, 404);
    assert.ok(existsSync(join(mapsDir, link.replace('/assets/', '') + '.map')));
  }
});

const readMap = async (name: string) =>
  JSON.parse(await readFile(join(mapsDir, name), 'utf8')) as {
    sources: string[];
    sourcesContent: string[];
  };

test('the browser gets no code of the worker or the assistant', async () => {
  const allowed =
    /(?:^|\/)(?:src\/web\/|src\/shared\/|src\/assistant\/contract\.ts$|node_modules\/preact\/)|^virtual:styles\//;
  const names = (await readdir(mapsDir)).filter((name) => !name.startsWith('index.'));
  assert.ok(names.length > 3);
  for (const name of names) {
    const { sources, sourcesContent } = await readMap(name);
    assert.deepEqual(
      sources.filter((path) => !allowed.test(path) || /preact-render|islands\.gen/.test(path)),
      name.startsWith('app-') ? ['../src/web/client/islands.gen.ts'] : [],
      name,
    );
    assert.doesNotMatch(sourcesContent.join('\n'), new RegExp(reviewerFixture.value));
  }
});

test('no script has a pattern that the oldest supported browsers cannot read', async () => {
  const worker = await loadWorker(outDir);
  const names = (await readdir(mapsDir)).filter((name) => /^(?!index\.).*\.js\.map$/.test(name));
  assert.ok(names.length > 5);
  for (const name of names) {
    const path = `/assets/${name.replace(/\.map$/, '')}`;
    const code = await (await worker.fetch(new Request(`https://site.example${path}`))).text();
    assert.ok(code.length > 20, path);
    // A look at what stands before. Safari 15.4 to 16.3 would drop the whole script.
    assert.equal(/.{0,40}\(\?<[=!].{0,40}/.exec(code)?.[0], undefined, path);
  }
});

test('the script of every page holds no Preact, no page and no component', async () => {
  const names = await readdir(mapsDir);
  const app = names.filter((name) => /^app-.*\.js\.map$/.test(name));
  assert.equal(app.length, 1);
  const { sources } = await readMap(app[0] ?? '');
  assert.deepEqual(
    sources.filter((path) => !/^(\.\.\/)*src\/(web\/client|shared)\//.test(path)),
    [],
  );
});

test('pages for tests join a build only when it asks for them', async () => {
  const options = { outDir: join(folder, 'tests'), mapsDir: join(folder, 'tests-maps') };
  await build({ ...options, extraPages: 'tests/fixtures/pages', today: '2026-02-03' });
  const workshop = new Request('https://site.example/workshop');
  assert.equal((await (await loadWorker(outDir)).fetch(workshop)).status, 404);
  const response = await (await loadWorker(options.outDir)).fetch(workshop);
  assert.equal(response.status, 200);
  const page = await response.text();
  assert.match(page, /<h1>Workshop on 2026-02-03<\/h1>/);

  // Each island has a file of its own, which the page names only when it is needed at once.
  const { assets } = await readAssets(options.mapsDir);
  for (const name of ['counter', 'broken', 'fragile'])
    assert.ok(
      assets.some((file) => file.startsWith(`${name}.island-`)),
      name,
    );
  const far = page.slice(page.indexOf('id="far"'));
  assert.doesNotMatch(far, /modulepreload/);
  // They wait for the styles.
  assert.match(page, /<link rel="modulepreload" href="\/assets\/counter\.island-[^"]+" media="not/);
  // The generated files in src/ know nothing of the pages for tests.
  const list = await readFile(join(root, 'src/web/islands.gen.ts'), 'utf8');
  assert.doesNotMatch(list, /workshop/);
  await assert.rejects(build({ ...options, today: '2026-02-30' }), /is not a date/);
});

const readAssets = async (dir: string) => ({ assets: await readdir(dir) });

test('styles are joined in the order of their folders, and those of a page stand apart', async () => {
  const names = (await readdir(mapsDir)).filter((name) => name.endsWith('.css.map'));
  const sourcesOf = async (sheet: string) => {
    const { sources } = await readMap(names.find((name) => name.startsWith(`${sheet}-`)) ?? '');
    return sources.map((path) => path.replace(/^(\.\.\/)*/, ''));
  };
  assert.deepEqual(await sourcesOf('map'), ['src/web/pages/map/map.css']);
  const files = await sourcesOf('styles');
  assert.deepEqual(files.slice(0, 2), ['src/web/styles/tokens.css', 'src/web/styles/base.css']);
  const folders = ['src/web/components/', 'src/web/shell/'];
  const place = (path: string) => folders.findIndex((name) => path.startsWith(name));
  const rest = files.slice(2);
  assert.deepEqual(
    rest,
    rest.toSorted((a, b) => place(a) - place(b) || (a < b ? -1 : 1)),
  );
  assert.ok(rest.every((path) => place(path) >= 0));
});

test('neither the worker nor the browser code contains zod or the schemas', async () => {
  const maps = await readdir(mapsDir);
  assert.ok(maps.some((name) => name.startsWith('index.')));
  for (const name of maps) {
    const { sources } = JSON.parse(await readFile(join(mapsDir, name), 'utf8')) as {
      sources: string[];
    };
    assert.ok(sources.length);
    assert.deepEqual(
      sources.filter((path) => /node_modules\/zod|src\/data\//.test(path)),
      [],
      name,
    );
  }
  assert.doesNotMatch(await readFile(join(outDir, 'server/index.js'), 'utf8'), /ZodError|_zod/);
});

test('another year of figures is built and served, and the public dataset stays the same', async () => {
  const dataDir = join(folder, 'grown-data');
  const grown = { outDir: join(folder, 'grown'), mapsDir: join(folder, 'grown-maps'), dataDir };
  const files = await readDataFiles(join(root, 'data'));
  grow(files);
  await writeDataFiles(dataDir, files);
  await build(grown);

  const [worker, before] = [await loadWorker(grown.outDir), await loadWorker(outDir)];
  const get = (path: string, from = worker) =>
    from.fetch(new Request(`https://site.example${path}`));
  assert.equal(
    await (await get('/data/public.json')).text(),
    await (await get('/data/public.json', before)).text(),
  );

  const { observations } = files['series/combined.json'] as Entity.Series;
  const [row] = observations;
  assert.equal(row?.value, 0);
  const { series } = (await (await get('/data/v1/index.json')).json()) as {
    series: { id: string; from: string; files: { json: string; csv: string } }[];
  };
  const combined = series.find(({ id }) => id === 'combined');
  assert.ok(combined);
  assert.equal(combined.from, row.period);
  assert.deepEqual(
    ((await (await get(combined.files.json)).json()) as Entity.Series).observations,
    observations,
  );
  const csv = await get(combined.files.csv);
  assert.equal(csv.headers.get('content-type'), 'text/csv; charset=UTF-8');
  assert.ok((await csv.text()).includes(`"${row.period}","${row.value}"`));
});

test('invalid data stops the build and removes the earlier output', async () => {
  const dataDir = join(folder, 'data');
  const failingOut = join(folder, 'failing');
  await cp(join(root, 'data'), dataDir, { recursive: true });
  await cp(outDir, failingOut, { recursive: true });
  await writeFile(join(dataDir, 'layers.json'), '[{');
  await assert.rejects(
    build({ outDir: failingOut, mapsDir: join(folder, 'failing-maps'), dataDir }),
    {
      name: 'DataError',
      message: /layers\.json: is not valid JSON/,
    },
  );
  assert.equal(existsSync(failingOut), false);
});
