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
import type { Dataset } from '../../../src/shared/types.ts';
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

test('one more route and asset and another year of figures are built and served', async () => {
  const dataDir = join(folder, 'grown-data');
  const grown = { outDir: join(folder, 'grown'), mapsDir: join(folder, 'grown-maps'), dataDir };
  const files = await readDataFiles(join(root, 'data'));
  grow(files);
  await writeDataFiles(dataDir, files);
  await build(grown);

  const { default: worker } = (await import(
    pathToFileURL(join(grown.outDir, 'server/index.js')).href
  )) as { default: WorkerModule };
  const response = await worker.fetch(new Request('https://site.example/data/public.json'));
  const { founders, gis, metrics } = (await response.json()) as Dataset;
  assert.ok(founders.routes.some((route) => route.id === 'test-route'));
  const added = gis.assets.find((asset) => asset.id === 'test-asset');
  assert.ok(added);
  assert.ok(gis.layers.some((layer) => layer.id === added.layer));

  const row = metrics['combined']?.rows[0];
  assert.ok(row?.value);
  const answer = await worker.fetch(
    new Request('https://site.example/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: `Oil production in ${formatPeriod(row.period)}` }),
    }),
  );
  assert.ok((await answer.text()).includes(formatNumber(row.value)));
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
