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
import { formatNumber } from '../../../src/shared/format.ts';
import { formatPeriod } from '../../../src/shared/periods.ts';
import type { Dataset, Entity } from '../../../src/shared/types.ts';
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

test('the page links hashed files that the worker serves, with maps kept apart', async () => {
  const { default: worker } = (await import(
    pathToFileURL(join(outDir, 'server/index.js')).href
  )) as { default: WorkerModule };
  const get = (path: string) => worker.fetch(new Request('https://site.example' + path));
  const page = await (await get('/')).text();
  const links = [...page.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].map(([, path]) => path);
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.match(link ?? '', /^\/assets\/app-[A-Z0-9]{8}\.(js|css)$/);
    assert.equal((await get(link ?? '')).status, 200);
    assert.equal((await get(link + '.map')).status, 404);
    assert.ok(existsSync(join(mapsDir, (link ?? '').replace('/assets/', '') + '.map')));
  }
});

test('the browser gets no code of the worker or the assistant', async () => {
  const allowed =
    /(?:^|\/)(?:src\/web\/|src\/shared\/|src\/assistant\/contract\.ts$|node_modules\/preact\/)/;
  for (const name of (await readdir(mapsDir)).filter((item) => item.startsWith('app-'))) {
    const { sources, sourcesContent } = JSON.parse(await readFile(join(mapsDir, name), 'utf8')) as {
      sources: string[];
      sourcesContent: string[];
    };
    assert.deepEqual(
      sources.filter((path) => !allowed.test(path)),
      [],
      name,
    );
    assert.doesNotMatch(sourcesContent.join('\n'), new RegExp(reviewerFixture.value));
  }
});

test('neither the worker nor the browser code contains zod or the schemas', async () => {
  const maps = await readdir(mapsDir);
  assert.deepEqual(maps.map((name) => name.split(/[-.]/)[0]).toSorted(), ['app', 'app', 'index']);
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

  const load = async (dir: string) =>
    ((await import(pathToFileURL(join(dir, 'server/index.js')).href)) as { default: WorkerModule })
      .default;
  const [worker, before] = [await load(grown.outDir), await load(outDir)];
  const get = (path: string, from = worker) =>
    from.fetch(new Request(`https://site.example${path}`));
  assert.equal(
    await (await get('/data/public.json')).text(),
    await (await get('/data/public.json', before)).text(),
  );

  const { observations } = files['series/combined.json'] as Entity.Series;
  const [row] = observations;
  assert.ok(row?.value);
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

test('the page shows the navigation before its script has run', async () => {
  const { default: worker } = (await import(
    pathToFileURL(join(outDir, 'server/index.js')).href
  )) as { default: WorkerModule };
  const page = await (await worker.fetch(new Request('https://site.example/'))).text();
  assert.match(page, /<nav aria-label="Main navigation">.*Evidence assistant<\/a>/s);
  assert.match(page, /<main[^>]*><p class="loading" role="status">Loading/);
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
