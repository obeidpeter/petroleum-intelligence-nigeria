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
import { fixed, listsOf, twice } from '../../fixtures/double.ts';
import { openSite, Page, type Site } from './site.ts';

const kilobyte = 1000;
const bytes = (text: string) => Buffer.byteLength(text);
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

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

/** With these the search finds the records of every page, also of those that are not built yet. */
const extraPages = 'tests/fixtures/pages';

/** Milliseconds of the processor. A start has to leave no work to the page that comes first. */
const startLimits = { start: 500, page: 20, find: 10, ask: 100 };
type Part = keyof typeof startLimits;
const parts = Object.keys(startLimits) as Part[];

test('the worker is ready within 500 ms and has prepared the first answers', async (t) => {
  const outDir = join(folder, 'complete');
  await build({ outDir, mapsDir: join(folder, 'complete-maps'), extraPages });
  // The host knows that the worker is a module. Without this, Node would read all of it twice.
  await writeFile(join(outDir, 'package.json'), '{ "type": "module" }');
  // Whatever the first reader asks: every question that the page offers comes first once.
  const questions = (await real.open('/ask'))
    .all('main button[name="q"]')
    .map(({ attribs }) => attribs['value'] ?? '');
  assert.ok(questions.length > 1);
  for (const question of questions) {
    const starts: Record<Part | 'rest', number>[] = [];
    // The least of several, because the other tests run at the same time and slow the processor.
    const time = (part: Part | 'rest') => Math.min(...starts.map((each) => each[part]));
    const isWithin = (part: Part) => time(part) < startLimits[part];
    // Each start needs a process of its own, because Node keeps a module that it has loaded.
    while (starts.length < 3 || (starts.length < 15 && !parts.every(isWithin))) {
      const { stdout } = await run(process.execPath, [
        '--input-type=module',
        '--eval',
        firstAnswers,
        pathToFileURL(join(outDir, 'server/index.js')).href,
        question,
      ]);
      const { kind, ...times } = JSON.parse(stdout) as (typeof starts)[number] & { kind: string };
      assert.equal(kind, 'answer', question);
      starts.push(times);
    }
    const shown = (part: Part | 'rest') => `${time(part).toFixed(1)} ms`;
    t.diagnostic(
      `the least of ${starts.length}: start ${shown('start')} and ${shown('rest')} after it, page ${shown('page')}, search ${shown('find')}, “${question}” ${shown('ask')}`,
    );
    // Node still has to compile what the first answers use, so each takes longer than a later one.
    for (const part of parts)
      assert.ok(isWithin(part), `${part} takes ${shown(part)} before “${question}”`);
  }
});

const run = promisify(execFile);
/** The time of the processor for the start of a worker, its first page, search and question. */
const firstAnswers = `
  const time = async (task) => {
    const start = process.cpuUsage();
    await task();
    const { user, system } = process.cpuUsage(start);
    return (user + system) / 1000;
  };
  let worker, kind;
  const open = async (path, init) =>
    (await worker.fetch(new Request('https://site.example' + path, init))).text();
  const question = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question: process.argv[2] }),
  };
  await new Response('').text();
  const start = await time(async () => (worker = (await import(process.argv[1])).default));
  // Node tidies up on other threads after the start, which is no cost of the first page.
  const rest = await time(() => new Promise((done) => setTimeout(done, 100)));
  const page = await time(() => open('/about'));
  const find = await time(() => open('/api/find?q=condensate'));
  const ask = await time(async () => ({ kind } = JSON.parse(await open('/api/ask', question))));
  console.log(JSON.stringify({ start, rest, page, find, ask, kind }));
`;

// ---------- Every page, also with twice as many records ----------

const real = await openSite();
const double = await openSite({ data: twice(real.data) });

/** The addresses that are measured together: those of one pattern, and each one with a query. */
function groupsOf(site: Site): Map<string, readonly string[]> {
  const groups = new Map<string, string[]>();
  for (const { addresses, examples } of site.pages.listPages(site.data)) {
    for (const address of addresses) {
      const pattern = site.pages.findPage(address)?.pattern ?? '';
      groups.set(pattern, [...(groups.get(pattern) ?? []), address]);
    }
    for (const address of examples) groups.set(address, [address]);
  }
  return groups;
}

test('the larger data has more of everything than the real data', () => {
  const lists = new Map(listsOf(double.data));
  assert.ok(lists.size > 10);
  for (const [name, records] of listsOf(real.data)) {
    const found = lists.get(name) ?? [];
    if (fixed.includes(name)) assert.deepEqual(found, records);
    else assert.ok(found.length >= records.length * 2, name);
    assert.ok(JSON.stringify(found).length >= JSON.stringify(records).length, name);
  }
});

const both = { 'the data': real, 'twice the data': double };
for (const [name, site] of Object.entries(both))
  test(`no page takes more than 200 KB with ${name}`, async () => {
    for (const address of [...groupsOf(site).values()].flat()) {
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

/** Reads an answer as the host does, which passes the bytes on and makes no text of them again. */
const send = (response: Response) => response.arrayBuffer();

for (const [name, site] of Object.entries(both))
  test(`a page is written in less than 10 ms at the median with ${name}`, async (t) => {
    const slow: string[] = [];
    for (const [group, addresses] of groupsOf(site)) {
      const times: number[] = [];
      // Every address once, or a few of them several times, after a start that does not count.
      for (let turn = 0; turn < Math.max(40, addresses.length); turn++) {
        const address = addresses[turn % addresses.length] ?? '';
        const time = await processorTime(async () => send(await site.fetch(address)));
        if (turn >= 10) times.push(time);
      }
      const time = median(times);
      t.diagnostic(`${group}: ${time.toFixed(2)} ms`);
      if (time >= 10) slow.push(`${group} takes ${time.toFixed(1)} ms`);
    }
    assert.deepEqual(slow, []);
  });

// ---------- The search, with everything that it will find ----------

test('the results of a search keep the limits of a page, however many there are', async (t) => {
  const slow: string[] = [];
  // Words that stand in very many texts, and one that has to be corrected.
  const queries = ['gas', 'oil', 'licence', 'a', 'nigeria', 'gas&kind=place', 'oil&kind=term'];
  for (const [name, { data }] of Object.entries(both)) {
    const site = await openSite({ extraPages, data });
    for (const query of [...queries, 'gas&kind=source', 'condesate', 'gas plant in rivers']) {
      const address = `/search?q=${query.replaceAll(' ', '+')}`;
      const { html } = await site.open(address);
      assert.ok(bytes(html) < 200 * kilobyte, `${address} takes ${bytes(html)} bytes`);
      const times: number[] = [];
      for (let turn = 0; turn < 40; turn++) {
        const time = await processorTime(async () => send(await site.fetch(address)));
        if (turn >= 10) times.push(time);
      }
      const time = median(times);
      t.diagnostic(`${address} with ${name}: ${bytes(html)} bytes, ${time.toFixed(2)} ms`);
      if (time >= 10) slow.push(`${address} takes ${time.toFixed(1)} ms with ${name}`);
    }
  }
  assert.deepEqual(slow, []);
});
