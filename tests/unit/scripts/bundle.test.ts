import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';
import { build, root } from '../../../scripts/lib/bundle.ts';
import type { WorkerModule } from '../../../scripts/lib/dev-server.ts';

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
    assert.match(link ?? '', /^\/assets\/(app|styles)-[A-Z0-9]{8}\.(js|css)$/);
    assert.equal((await get(link ?? '')).status, 200);
    assert.equal((await get(link + '.map')).status, 404);
    assert.ok(existsSync(join(mapsDir, (link ?? '').replace('/assets/', '') + '.map')));
  }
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
  await writeFile(join(dataDir, 'gis.json'), '{ "layers": [');
  await assert.rejects(
    build({ outDir: failingOut, mapsDir: join(folder, 'failing-maps'), dataDir }),
    {
      name: 'DataError',
      message: /gis\.json is not valid JSON/,
    },
  );
  assert.equal(existsSync(failingOut), false);
});
