// Sizes and times. docs/architecture.md has the limits and the reasons for them.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { build } from '../../../scripts/lib/bundle.ts';
import type { WorkerModule } from '../../../scripts/lib/dev-server.ts';
import { makeLargeSiteData } from '../../fixtures/large.ts';
import { openSite, Page, type Site } from './site.ts';

const run = promisify(execFile);
const kilobyte = 1000;
const bytes = (text: string) => Buffer.byteLength(text);

let folder: string, worker: WorkerModule;
before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'limits-'));
  await build({ outDir: join(folder, 'out'), mapsDir: join(folder, 'maps') });
  const file = join(folder, 'out/server/index.js');
  worker = ((await import(pathToFileURL(file).href)) as { default: WorkerModule }).default;
});
after(() => rm(folder, { recursive: true }));

const load = async (path: string) => {
  const response = await worker.fetch(new Request(`https://site.example${path}`));
  assert.equal(response.status, 200, path);
  return response.text();
};

/** What a page loads at once: its HTML, the styles, the scripts and the islands that start now. */
async function firstVisit(path: string) {
  const html = await load(path);
  const page = new Page(html);
  const names = page
    .all('script[src], link[rel="stylesheet"], link[rel="modulepreload"]')
    .map(({ attribs }) => attribs['src'] ?? attribs['href'] ?? '');
  const files = await Promise.all(
    [...new Set(names)].map(async (name) => ({ name, size: bytes(await load(name)) })),
  );
  return [{ name: path, size: bytes(html) }, ...files];
}
const total = (files: { size: number }[]) => files.reduce((sum, { size }) => sum + size, 0);

test('a first visit to the start page takes less than 200 KB', async (t) => {
  const files = await firstVisit('/');
  t.diagnostic(files.map(({ name, size }) => `${name} ${size}`).join(', '));
  assert.ok(total(files) < 200 * kilobyte, `${total(files)} bytes`);
});

test('the scripts of every page take less than 40 KB', async () => {
  const page = new Page(await load('/'));
  const shared = page.all('head script[src], head link[rel="modulepreload"]');
  assert.ok(shared.length >= 2);
  const sizes = shared.map(async ({ attribs }) => ({
    size: bytes(await load(attribs['src'] ?? attribs['href'] ?? '')),
  }));
  assert.ok(total(await Promise.all(sizes)) < 40 * kilobyte);
});

test('the worker takes less than 5 MiB', async () => {
  const { length } = await readFile(join(folder, 'out/server/index.js'));
  assert.ok(length < 5 * 1024 * 1024, `${length} bytes`);
});

// ---------- Every page, also with as many records as the site is expected to hold ----------

const real = await openSite();
const large = await openSite({ data: makeLargeSiteData() });
const addressesOf = (site: Site) => site.pages.listPages(site.data);

for (const [name, site] of Object.entries({ 'the data': real, 'more data': large }))
  test(`no page takes more than 200 KB with ${name}`, async () => {
    for (const { addresses } of addressesOf(site))
      for (const address of addresses) {
        const { html } = await site.open(address);
        assert.ok(bytes(html) < 200 * kilobyte, `${address} takes ${bytes(html)} bytes`);
      }
  });

/** The time that the processor needs for a task, in milliseconds. Other programs do not count. */
async function processorTime(task: () => Promise<unknown>): Promise<number> {
  const start = process.cpuUsage();
  await task();
  const { user, system } = process.cpuUsage(start);
  return (user + system) / 1000;
}
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

test('a page is written in less than 10 ms at the median', async (t) => {
  for (const site of [real, large])
    for (const { id, addresses } of addressesOf(site)) {
      const times: number[] = [];
      // Every address once, or a few of them several times, after a start that does not count.
      for (let turn = 0; turn < Math.max(40, addresses.length); turn++) {
        const address = addresses[turn % addresses.length] ?? '';
        const time = await processorTime(async () => (await site.fetch(address)).text());
        if (turn >= 10) times.push(time);
      }
      const time = median(times);
      t.diagnostic(`${id}: ${time.toFixed(2)} ms`);
      assert.ok(time < 10, `${id} takes ${time.toFixed(1)} ms`);
    }
});

// ---------- The search, with everything that it will find ----------

const extraPages = 'tests/fixtures/pages';

test('the worker starts in less than 150 ms, and is ready to search then', async (t) => {
  const outDir = join(folder, 'complete');
  await build({ outDir, mapsDir: join(folder, 'complete-maps'), extraPages });
  const { href } = pathToFileURL(join(outDir, 'server/index.js'));
  // Node would first find out which kind of module this is.
  await writeFile(join(outDir, 'package.json'), '{ "type": "module" }');
  // The time of the processor, as above. Threads of Node that help it are in it too.
  const script = `
    const time = () => (({ user, system }) => (user + system) / 1000)(process.cpuUsage());
    const times = [time()];
    const { default: worker } = await import(${JSON.stringify(href)});
    times.push(time());
    await (await worker.fetch(new Request('https://site.example/api/find?q=gas'))).text();
    times.push(time());
    console.log(JSON.stringify([times[1] - times[0], times[2] - times[1]]));`;
  let [start, search] = [Infinity, Infinity];
  // A new process each time, because only a first start counts. A busy machine makes one slower and
  // never faster, so the best of three is taken, and of more while that is over the limit.
  for (let turn = 0; turn < 3 || (turn < 15 && (start >= 150 || search >= 100)); turn++) {
    const { stdout } = await run(process.execPath, ['--input-type=module', '-e', script]);
    const [ownStart = NaN, ownSearch = NaN] = JSON.parse(stdout) as number[];
    start = Math.min(start, ownStart);
    search = Math.min(search, ownSearch);
  }
  t.diagnostic(`start ${start.toFixed(0)} ms, first search ${search.toFixed(0)} ms`);
  assert.ok(start < 150, `the start takes ${start} ms`);
  assert.ok(search < 100, `the first search takes ${search} ms`);
});

test('the results of a search keep the limits of a page, however many there are', async (t) => {
  const sites = [
    await openSite({ extraPages }),
    await openSite({ extraPages, data: makeLargeSiteData() }),
  ];
  // Words that stand in very many texts, and one that has to be corrected.
  const queries = ['gas', 'oil', 'licence', 'a', 'nigeria', 'gas&kind=place', 'oil&kind=term'];
  for (const query of [...queries, 'gas&kind=source', 'condesate', 'gas plant in rivers'])
    for (const site of sites) {
      const address = `/search?q=${query.replaceAll(' ', '+')}`;
      const { html } = await site.open(address);
      assert.ok(bytes(html) < 200 * kilobyte, `${address} takes ${bytes(html)} bytes`);
      const times: number[] = [];
      for (let turn = 0; turn < 25; turn++) {
        const time = await processorTime(async () => (await site.fetch(address)).text());
        if (turn >= 10) times.push(time);
      }
      const time = median(times);
      t.diagnostic(`${address}: ${bytes(html)} bytes, ${time.toFixed(2)} ms`);
      assert.ok(time < 10, `${address} takes ${time.toFixed(1)} ms`);
    }
});
