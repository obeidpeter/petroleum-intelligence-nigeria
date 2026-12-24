// Sizes and times. docs/architecture.md has the limits and the reasons for them. They stand apart from
// the unit tests, which run many at once and make every time longer.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { build } from '../../scripts/lib/bundle.ts';
import type { WorkerModule } from '../../scripts/lib/dev-server.ts';
import { fixed, listsOf, twice } from '../fixtures/double.ts';
import { openSite, Page, type Site } from '../unit/web/site.ts';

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

test('the worker holds less than 80 MB after every page and many questions', async (t) => {
  const questions = (await real.open('/ask'))
    .all('main button[name="q"]')
    .map(({ attribs }) => attribs['value'] ?? '');
  assert.ok(questions.length > 1);
  const list = join(folder, 'addresses.json');
  const addresses = [...groupsOf(real).values()].flat();
  await writeFile(list, JSON.stringify({ addresses, questions }));
  const { stdout } = await run(process.execPath, [
    '--expose-gc',
    // The host stops a worker at 128 MB, and the rubbish between two collections counts as well.
    '--max-old-space-size=110',
    '--input-type=module',
    '--eval',
    memoryAfter,
    pathToFileURL(join(folder, 'out/server/index.js')).href,
    list,
  ]);
  const megabytes = Number(stdout) / 1024 / 1024;
  t.diagnostic(`${megabytes.toFixed(1)} MB after ${addresses.length} addresses`);
  assert.ok(megabytes > 10 && megabytes < 80, `${megabytes.toFixed(1)} MB`);
});

/** The gallery and the other pages that only test builds have. */
const extraPages = 'tests/fixtures/pages';

/**
 * Milliseconds of the processor. A start has to leave no work to the page that comes first. The
 * platform refuses a worker that takes a second to start, see docs/architecture.md.
 */
const startLimits = { start: 600, page: 20, find: 10, warmUp: 400, ask: 100 };
type Part = keyof typeof startLimits;
const parts = Object.keys(startLimits) as Part[];

test('the worker is ready within 600 ms, and the assistant soon after the first page', async (t) => {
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
    const time = (part: Part | 'rest') => Math.min(...starts.map((each) => each[part]));
    const isWithin = (part: Part) => time(part) < startLimits[part];
    // Each start needs a process of its own, because Node keeps a module that it has loaded.
    while (starts.length < 3 || (starts.length < tries && !parts.every(isWithin))) {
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
      `the least of ${starts.length}: start ${shown('start')} and ${shown('rest')} after it, page ${shown('page')}, search ${shown('find')}, then ${shown('warmUp')} for the assistant, “${question}” ${shown('ask')}`,
    );
    // Node still has to compile what the first answers use, so each takes longer than a later one.
    for (const part of parts)
      assert.ok(isWithin(part), `${part} takes ${shown(part)} before “${question}”`);
  }
});

test('the first answer of each type of page after a start takes less than 80 ms', async (t) => {
  const file = pathToFileURL(join(folder, 'complete/server/index.js')).href;
  const first = async (address: string) => {
    const { stdout } = await run(process.execPath, [
      '--input-type=module',
      '--eval',
      firstPage,
      file,
      address,
    ]);
    return Number(stdout);
  };
  const longest = new Map<string, { address: string; size: number }>();
  for (const { addresses } of real.pages.listPages(real.data))
    for (const address of addresses) {
      const pattern = real.pages.findPage(address)?.pattern ?? '';
      const size = bytes((await real.open(address)).html);
      if (size > (longest.get(pattern)?.size ?? 0)) longest.set(pattern, { address, size });
    }
  const slow: string[] = [];
  for (const { address } of longest.values()) {
    const time = await leastOf(80, () => first(address));
    t.diagnostic(`${address}: ${time.toFixed(0)} ms`);
    if (time >= 80) slow.push(`${address} takes ${time.toFixed(0)} ms`);
  }
  assert.deepEqual(slow, []);
});

/**
 * Other programs on the same processor make a measurement longer and never shorter, and what is too
 * slow is so every time. So a time above its limit is measured again, this often at most.
 */
const tries = 16;

/** The least of the times, up to the first one below the limit. */
async function leastOf(limit: number, measure: () => Promise<number>) {
  let least = Infinity;
  for (let turn = 0; turn < tries && least >= limit; turn++)
    least = Math.min(least, await measure());
  return least;
}

const run = promisify(execFile);
/**
 * The time of the processor for one page, in a worker that has only answered whether it is there.
 * Node loads its own parts for requests with that.
 */
const firstPage = `
  const { default: worker } = await import(process.argv[1]);
  const open = async (path) =>
    (await worker.fetch(new Request('https://site.example' + path))).arrayBuffer();
  await open('/healthz');
  await new Promise((done) => setTimeout(done, 100));
  const start = process.cpuUsage();
  await open(process.argv[2]);
  const { user, system } = process.cpuUsage(start);
  console.log((user + system) / 1000);
`;
/**
 * The time of the processor for the start of a worker, its first page and search, the work after
 * the first response, and the first question.
 */
const firstAnswers = `
  const time = async (task) => {
    const start = process.cpuUsage();
    await task();
    const { user, system } = process.cpuUsage(start);
    return (user + system) / 1000;
  };
  let worker, kind;
  const later = [];
  const lifetime = { waitUntil: (work) => later.push(work) };
  const open = async (path, init, ...more) =>
    (await worker.fetch(new Request('https://site.example' + path, init), {}, ...more)).text();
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
  const warmUp = await time(async () => {
    await open('/healthz', {}, lifetime);
    await Promise.all(later);
  });
  const ask = await time(async () => ({ kind } = JSON.parse(await open('/api/ask', question))));
  console.log(JSON.stringify({ start, rest, page, find, warmUp, ask, kind }));
`;

/** The memory that a worker keeps when it has written every page and answered questions. */
const memoryAfter = `
  import { readFile } from 'node:fs/promises';
  const { default: worker } = await import(process.argv[1]);
  const { addresses, questions } = JSON.parse(await readFile(process.argv[2], 'utf8'));
  const later = [];
  const lifetime = { waitUntil: (work) => later.push(work) };
  const open = async (path, init) => {
    const request = new Request('https://site.example' + path, init);
    const response = await worker.fetch(request, {}, lifetime);
    if (response.status !== 200) throw new Error(path + ' gives HTTP ' + response.status);
    await response.arrayBuffer();
  };
  for (const address of addresses) await open(address);
  await Promise.all(later);
  for (let turn = 0; turn < 200; turn++)
    await open('/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // Each question is another one, so that no answer is kept from before.
      body: JSON.stringify({ question: questions[turn % questions.length] + ' ' + turn }),
    });
  gc();
  console.log(process.memoryUsage().heapUsed);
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

/** What an address takes at the median, after a start that does not count. */
async function typicalTime(site: Site, addresses: readonly string[]): Promise<number> {
  const times: number[] = [];
  // Every address once, or a few of them several times.
  for (let turn = 0; turn < Math.max(40, addresses.length); turn++) {
    const address = addresses[turn % addresses.length] ?? '';
    const time = await processorTime(async () => send(await site.fetch(address)));
    if (turn >= 10) times.push(time);
  }
  return median(times);
}

/** Reads an answer as the host does, which passes the bytes on and makes no text of them again. */
const send = (response: Response) => response.arrayBuffer();

for (const [name, site] of Object.entries(both))
  test(`a page is written in less than 10 ms at the median with ${name}`, async (t) => {
    const slow: string[] = [];
    for (const [group, addresses] of groupsOf(site)) {
      const time = await leastOf(10, () => typicalTime(site, addresses));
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
  // As long as a question can be, with words that are everywhere and words that are nowhere.
  const questions = [
    'which companies own the pipeline between escravos lagos warri and ibadan depot',
    'how much oil did nigeria produce in october compared with last year november',
    'zebra umbrella quantum violin teapot marble lantern orchid',
  ];
  for (const [name, { data }] of Object.entries(both)) {
    const site = await openSite({ extraPages, data });
    for (const query of [
      ...queries,
      ...questions,
      'gas&kind=source',
      'condesate',
      'gas plant in rivers',
    ]) {
      const address = `/search?q=${query.replaceAll(' ', '+')}`;
      const { html } = await site.open(address);
      assert.ok(bytes(html) < 200 * kilobyte, `${address} takes ${bytes(html)} bytes`);
      const time = await leastOf(10, () => typicalTime(site, [address]));
      t.diagnostic(`${address} with ${name}: ${bytes(html)} bytes, ${time.toFixed(2)} ms`);
      if (time >= 10) slow.push(`${address} takes ${time.toFixed(1)} ms with ${name}`);
    }
  }
  assert.deepEqual(slow, []);
});
