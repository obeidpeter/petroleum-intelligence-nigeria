// Runs the built worker the way a host without Node would.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { transform } from 'esbuild';
import { build, root } from '../../../scripts/lib/bundle.ts';
import type { WorkerModule } from '../../../scripts/lib/dev-server.ts';
import { readDataFiles } from '../../../src/data/load.ts';
import type { Dataset, Entity } from '../../../src/shared/types.ts';
import { writeDataFiles } from '../../fixtures/data.ts';
import { grow } from '../../fixtures/grow.ts';

/** What the worker may use, beside the language itself. All of it is part of web standards. */
const webGlobals = {
  Request,
  Response,
  Headers,
  URL,
  URLSearchParams,
  TextEncoder,
  TextDecoder,
  crypto,
  atob,
  btoa,
};

let folder: string, code: string, worker: WorkerModule;
const log: unknown[][] = [];

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'built-worker-'));
  await build({ outDir: join(folder, 'out'), mapsDir: join(folder, 'maps') });
  code = await readFile(join(folder, 'out/server/index.js'), 'utf8');
  worker = await load(code);
});
after(() => rm(folder, { recursive: true }));

/** Evaluates a module where nothing exists but the language and the names above. */
async function load(source: string): Promise<WorkerModule> {
  // As a script, because a context can run modules only behind a flag of Node.
  const script = await transform(source, { format: 'iife', globalName: 'bundle' });
  const console = { error: (...line: unknown[]) => log.push(line) };
  const context = createContext({ ...webGlobals, console });
  assert.equal(
    runInContext('[typeof process, typeof Buffer, typeof require, typeof global].join()', context),
    'undefined,undefined,undefined,undefined',
  );
  runInContext(script.code, context);
  return runInContext('bundle.default', context) as WorkerModule;
}

const send = (path: string, init?: RequestInit) =>
  worker.fetch(new Request('https://site.example' + path, init));
const question = {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: '{"question":"What does MMSCF mean?"}',
};

test('the worker answers every kind of request without Node', async () => {
  const expected: [path: string, init: RequestInit, status: number][] = [
    ['/', {}, 200],
    ['/robots.txt', {}, 200],
    ['/data/public.json', {}, 200],
    ['/data/v1/index.json', {}, 200],
    ['/data/v1/series/gas.csv', {}, 200],
    ['/data/v1/series/none.csv', {}, 404],
    ['/data/nigeria-adm1.geojson', { method: 'HEAD' }, 200],
    ['/', { headers: { 'if-none-match': '*' } }, 304],
    ['/about', { headers: { accept: 'text/html' } }, 200],
    ['/About/', {}, 308],
    ['/about', { method: 'POST' }, 405],
    ['/feed.xml', {}, 200],
    ['/sitemap.xml', {}, 200],
    ['/api/find?q=correction', {}, 200],
    ['/api/series.csv?s=combined&from=2026-01&to=2026-02', {}, 200],
    ['/api/series.csv?s=combined&from=2026-02&to=2026-01', {}, 400],
    ['/api/series.csv?s=none&from=2026-01&to=2026-02', {}, 404],
    ['/api/permissions', {}, 200],
    ['/api/restricted-check', {}, 403],
    ['/api/ask', question, 200],
    ['/api/ask', { ...question, body: '{' }, 400],
    ['/api/ask', { ...question, body: ' '.repeat(3001) }, 413],
    ['/api/ask', { method: 'OPTIONS' }, 204],
    ['/api/ask', {}, 405],
    ['/nope', {}, 404],
    ['/api/nope', {}, 404],
  ];
  for (const [path, init, status] of expected) {
    const response = await send(path, init);
    assert.equal(response.status, status, `${init.method ?? 'GET'} ${path}`);
    assert.ok(response.headers.get('content-security-policy'), path);
  }
  assert.deepEqual(log, []);
});

test('the notes on the terms of a source stay in data/', async () => {
  const files = Object.entries(await readDataFiles(join(root, 'data')));
  const notes = files.flatMap(([path, content]) => {
    const { terms } = path.startsWith('sources/') ? (content as Entity.Source) : {};
    return terms && terms.status !== 'stated' ? terms.statement : [];
  });
  assert.ok(notes.some((note) => /Pages read/.test(note)));
  for (const note of notes) assert.ok(!code.includes(note.slice(0, 40)), note);
});

test('a failure is caught without Node too', async () => {
  const broken = {
    url: 'https://site.example/api/ask',
    method: 'POST',
    headers: { get: () => 'application/json' },
    body: 'not a stream',
  };
  const response = await worker.fetch(broken as unknown as Request);
  assert.equal(response.status, 500);
  assert.equal(log.length, 1);
  assert.match(String(log[0]), /"route":"\/api\/ask","error":"TypeError"/);
});

test('tags name the content that is sent', async () => {
  const page = await (await send('/')).text();
  const assets = [...page.matchAll(/"(\/assets\/[^"]+)"/g)].map(([, path]) => path ?? '');
  assert.ok(assets.length >= 3);
  const files = [
    '/data/public.json',
    '/data/nigeria-adm1.geojson',
    '/data/v1/index.json',
    '/data/v1/series/gas.json',
    '/data/v1/series/gas.csv',
  ];
  for (const path of [...files, ...assets]) {
    const response = await send(path);
    const tag = response.headers.get('etag') ?? '';
    const immutable = response.headers.get('cache-control')?.includes('immutable');
    const content = Buffer.from(await response.arrayBuffer());
    assert.equal(tag, `"${createHash('sha256').update(content).digest('hex')}"`, path);
    assert.equal((await send(path, { headers: { 'if-none-match': tag } })).status, 304, path);
    assert.equal(immutable, assets.includes(path), path);
  }
});

test('a page carries the day in Lagos, and its tag as well', async () => {
  const hour = 60 * 60 * 1000;
  const [early, late] = [Date.now(), Date.now() + 1000].map((time) =>
    new Date(time + hour).toISOString().slice(0, 10),
  );
  const response = await send('/about');
  const day = /<html [^>]*data-today="([^"]+)"/.exec(await response.text())?.[1] ?? '';
  assert.ok([early, late].includes(day), day);
  assert.ok(response.headers.get('etag')?.includes(`-${day}-`));
});

test('no request can choose the day', async () => {
  for (const [path, headers] of [
    ['/about?today=2020-01-01&date=2020-01-01', {}],
    ['/about', { 'x-today': '2020-01-01', date: 'Wed, 01 Jan 2020 00:00:00 GMT' }],
  ] as const)
    assert.doesNotMatch(
      await (await send(path, { headers: { ...headers } })).text(),
      /data-today="2020/,
    );
});

test('crawlers are asked to stay away', async () => {
  const rules = await (await send('/robots.txt')).text();
  assert.deepEqual(
    rules.split('\n').filter((line) => line && !line.startsWith('#')),
    ['User-agent: *', 'Disallow: /'],
  );
});

test('the version stays the same for the same files and changes with the data', async () => {
  const health = async (current: WorkerModule) =>
    (await (await current.fetch(new Request('https://site.example/healthz'))).json()) as {
      status: string;
      version: string;
      dataCheckedOn: string;
    };
  const first = await health(worker);
  const { checkedOn } = (await (await send('/data/public.json')).json()) as Dataset;
  assert.match(first.version, /^[0-9a-f]{12}$/);
  assert.deepEqual(first, { status: 'ok', version: first.version, dataCheckedOn: checkedOn });

  const rebuild = async (name: string, dataDir = join(root, 'data')) => {
    const outDir = join(folder, name);
    await build({ outDir, mapsDir: join(folder, `${name}-maps`), dataDir });
    return readFile(join(outDir, 'server/index.js'), 'utf8');
  };
  assert.equal(await rebuild('again'), code);

  const dataDir = join(folder, 'data');
  const files = await readDataFiles(join(root, 'data'));
  grow(files);
  await writeDataFiles(dataDir, files);
  assert.notEqual(
    (await health(await load(await rebuild('grown', dataDir)))).version,
    first.version,
  );
});
