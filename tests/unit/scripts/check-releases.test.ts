import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { releasePolicy } from '../../../scripts/check-links.config.ts';
import { runReleaseCheck } from '../../../scripts/lib/check-releases-command.ts';
import {
  checkReleases,
  formatReleases,
  hasConnection,
  type ReleasePolicy,
} from '../../../scripts/lib/check-releases.ts';
import { readDataFiles } from '../../../src/data/load.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { addReleases, makeFiles, writeDataFiles } from '../../fixtures/data.ts';
import { closedPort } from '../../fixtures/http.ts';
import { answer, redirect, redirectWeb, robots, site, type Page } from '../../fixtures/site.ts';

const policy: ReleasePolicy = {
  keepOut: [],
  pauseMs: 0,
  maxPauseMs: 60_000,
  timeoutMs: 2000,
  loadTimeoutMs: 2000,
  maxFileBytes: 1000,
  maxRunBytes: 5000,
  maxPageBytes: 200_000,
};

const report = '%PDF-1.7 the report of 2025';
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

const source = (origin: string, changes: Partial<Entity.Source> = {}): Entity.Source => ({
  ...(makeFiles()['sources/gas.json'] as Entity.Source),
  url: `${origin}/list`,
  ...changes,
});
const release = (url: string, changes: Partial<Entity.Release> = {}): Entity.Release => ({
  id: 'gas-2025',
  source: 'gas',
  title: 'Gas report 2025',
  fileUrl: url,
  sha256: sha256(report),
  bytes: report.length,
  mediaType: 'application/pdf',
  retrievedOn: '2025-04-02',
  covers: { from: '2025-01', to: '2025-12' },
  extractor: 'test',
  ...changes,
});

/** A file with the size and the date that a site gives for it. */
const file =
  (content: string, headers: Record<string, string> = {}): Page =>
  ({ method }, response) => {
    response.writeHead(200, { 'content-length': String(content.length), ...headers });
    response.end(method === 'HEAD' ? undefined : content);
  };
/** Its size stays unknown, as with pages that are put together for each request. */
const stream =
  (content: string | Buffer, headers: Record<string, string> = {}): Page =>
  ({ method }, response) => {
    response.writeHead(200, { 'transfer-encoding': 'chunked', ...headers });
    response.end(method === 'HEAD' ? undefined : content);
  };

/** Looks at one release whose file is /gas-2025.pdf, and at no page. */
async function lookAt(
  t: TestContext,
  pages: Record<string, Page>,
  changes: Partial<Entity.Release> = {},
  limits: Partial<ReleasePolicy> = {},
) {
  const { origin, requests } = await site(t, pages);
  const item = release(`${origin}/gas-2025.pdf`, changes);
  const result = await checkReleases({ releases: [item], sources: [] }, { ...policy, ...limits });
  const [found] = result.files;
  assert.ok(found);
  return { ...result, found, origin, requests: requests.filter((r) => !r.endsWith('robots.txt')) };
}

// ---------- The files ----------

test('a file with the size and the date of the record is not loaded', async (t) => {
  const { found, requests, loadedBytes } = await lookAt(t, {
    '/gas-2025.pdf': file(report, { 'last-modified': 'Tue, 01 Apr 2025 10:00:00 GMT' }),
  });
  assert.equal(found.outcome, 'same');
  assert.equal(found.reason, 'the size is the same, and it has not changed since 2025-04-01');
  assert.deepEqual(requests, ['HEAD /gas-2025.pdf']);
  assert.equal(loadedBytes, 0);
});

test('a file of another size is loaded and its new checksum given', async (t) => {
  const corrected = `${report}, corrected`;
  const { found, requests, loadedBytes } = await lookAt(t, { '/gas-2025.pdf': file(corrected) });
  assert.equal(found.outcome, 'changed');
  assert.match(found.reason, /the size is 38 bytes and not 27, and so is the checksum/);
  assert.deepEqual(found.found, { sha256: sha256(corrected), bytes: corrected.length });
  assert.deepEqual(requests, ['HEAD /gas-2025.pdf', 'GET /gas-2025.pdf']);
  assert.equal(loadedBytes, corrected.length);
});

test('a wrong size, a newer date or no details at all are settled by the checksum', async (t) => {
  const later = { 'last-modified': 'Thu, 01 May 2025 10:00:00 GMT' };
  const wrongSize =
    (size: string): Page =>
    ({ method }, response) =>
      void (method === 'HEAD'
        ? response.writeHead(200, { 'content-length': size }).end()
        : response.end(report));
  for (const [page, reason] of [
    [wrongSize('7'), /the size is 7 bytes and not 27, but the checksum is the same/],
    // Far above every limit.
    [wrongSize('99999999999'), /not 27, but the checksum is the same/],
    [file(report, later), /the file has the date 2025-05-01, but the checksum is the same/],
    [stream(report), /neither a size nor a date, but the checksum is the same/],
  ] as const) {
    const { found, loadedBytes } = await lookAt(t, { '/gas-2025.pdf': page });
    assert.equal(found.outcome, 'same');
    assert.match(found.reason, reason);
    assert.equal(loadedBytes, report.length);
  }
  const changed = file(report.toUpperCase(), later);
  assert.equal((await lookAt(t, { '/gas-2025.pdf': changed })).found.outcome, 'changed');
});

test('the size of a compressed answer is not the size of the file', async (t) => {
  const { found } = await lookAt(t, {
    '/gas-2025.pdf': ({ method, headers }, response) => {
      assert.equal(headers['accept-encoding'], 'identity');
      if (method === 'HEAD')
        response.writeHead(200, { 'content-length': '9', 'content-encoding': 'gzip' }).end();
      else response.end(report);
    },
  });
  assert.equal(found.outcome, 'same');
  assert.match(found.reason, /neither a size nor a date/);
});

test('a site without HEAD gives the size with the first bytes', async (t) => {
  const { found, requests } = await lookAt(t, {
    '/gas-2025.pdf': ({ method, headers }, response) => {
      if (method === 'HEAD') return void response.writeHead(405).end();
      assert.equal(headers.range, 'bytes=0-1023');
      response.writeHead(206, { 'content-range': 'bytes 0-26/27' }).end(report);
    },
  });
  assert.equal(found.outcome, 'same');
  assert.equal(requests.length, 2);
});

test('a file that is gone is told from a site with a fault', async (t) => {
  const { found } = await lookAt(t, {});
  assert.equal(found.outcome, 'gone');
  assert.equal(found.isNoted, undefined);
  const notes = 'The publisher removed the file in May 2025.';
  assert.equal((await lookAt(t, {}, { notes })).found.isNoted, true);
  for (const [status, reason] of [
    [403, /refused an automated check \(HTTP 403\)/],
    [500, /answered with an error \(HTTP 500\)/],
  ] as const) {
    const answered = await lookAt(t, { '/gas-2025.pdf': answer(status) });
    assert.equal(answered.found.outcome, 'unclear');
    assert.match(answered.found.reason, reason);
  }
});

test('a file that has moved is followed, and its new address given', async (t) => {
  const { found, origin } = await lookAt(t, {
    '/gas-2025.pdf': redirect('/archive/gas-2025.pdf'),
    '/archive/gas-2025.pdf': file(report),
  });
  assert.equal(found.outcome, 'same');
  assert.deepEqual(found.redirects, [`${origin}/archive/gas-2025.pdf`]);
});

test('a web page or nothing in the place of the file is not a new version', async (t) => {
  const page = await lookAt(t, { '/gas-2025.pdf': file('<!doctype html><title>Sorry</title>') });
  assert.equal(page.found.outcome, 'unclear');
  assert.match(page.found.reason, /web page/);
  const nothing = await lookAt(t, { '/gas-2025.pdf': file('') });
  assert.equal(nothing.found.outcome, 'unclear');
  assert.match(nothing.found.reason, /empty file/);
});

test('a very slow answer and no answer are unclear, and the check goes on', async (t) => {
  const slow = await lookAt(t, { '/gas-2025.pdf': () => undefined }, {}, { timeoutMs: 100 });
  assert.equal(slow.found.outcome, 'unclear');
  assert.equal(slow.found.reason, 'it did not answer in time');

  // The first bytes come at once, and then nothing.
  const stuck: Page = ({ method }, response) => {
    response.writeHead(200, { 'content-length': '500' });
    if (method === 'HEAD') response.end();
    else response.write('%PDF');
  };
  const cut = await lookAt(t, { '/gas-2025.pdf': stuck }, {}, { loadTimeoutMs: 100 });
  assert.equal(cut.found.outcome, 'unclear');
  assert.equal(cut.found.reason, 'it did not answer in time');

  const nobody = `http://127.0.0.1:${await closedPort()}`;
  const { origin } = await site(t, { '/gas-2024.pdf': file(report) });
  const releases = [
    release(`${nobody}/gas-2025.pdf`),
    release(`${origin}/gas-2024.pdf`, { id: 'gas-2024' }),
  ];
  const result = await checkReleases({ releases, sources: [] }, policy);
  assert.deepEqual(
    result.files.map(({ release: id, outcome }) => `${id} ${outcome}`),
    ['gas-2025 unclear', 'gas-2024 same'],
  );
  assert.equal(hasConnection(result), true);
});

test('a page that does not begin to come is given up as soon as any other address', async (t) => {
  const start = performance.now();
  const { page } = await lookOn(t, () => undefined, {
    limits: { timeoutMs: 200, loadTimeoutMs: 20_000 },
  });
  assert.equal(page.reason, 'it did not answer in time');
  assert.ok(performance.now() - start < 5000);
});

test('a site that stops answering is left alone after two files, and the others are looked at', async (t) => {
  const quick = await site(t, { '/gas-2020.pdf': file(report) });
  /** It says at once how large its file is, and never delivers it. */
  const stuck: Page = ({ method }, response) => {
    response.writeHead(200, { 'content-length': '500' });
    if (method === 'HEAD') response.end();
    else response.write('%PDF');
  };
  const paths = [2021, 2022, 2023, 2024, 2025].map((year) => `/gas-${year}.pdf`);
  for (const [page, requested] of [
    [() => undefined, ['HEAD', 'GET', 'HEAD', 'GET']],
    [stuck, ['HEAD', 'GET', 'HEAD', 'GET', 'HEAD', 'HEAD', 'HEAD']],
  ] as const) {
    const silent = await site(t, Object.fromEntries(paths.map((path) => [path, page])));
    const releases = [
      ...paths.map((path) => release(`http://localhost:${silent.port}${path}`, { id: path })),
      release(`${quick.origin}/gas-2020.pdf`, {
        id: 'quick',
        covers: { from: '2020-01', to: '2020-12' },
      }),
    ];
    const { files } = await checkReleases(
      { releases, sources: [] },
      { ...policy, timeoutMs: 100, loadTimeoutMs: 100 },
    );
    assert.deepEqual(
      silent.requests.filter((item) => !item.endsWith('robots.txt')).map((r) => r.split(' ')[0]),
      requested,
    );
    assert.deepEqual(
      files.map(({ outcome }) => outcome),
      [...paths.map(() => 'unclear'), 'same'],
    );
    assert.equal(files[1]?.reason, 'it did not answer in time');
    assert.match(files[2]?.reason ?? '', /for 2 addresses in a row, so this one was not asked for/);
  }
});

test('a file above the limit is not loaded, whether the site gives its size or not', async (t) => {
  const large = await lookAt(t, { '/gas-2025.pdf': file('x'.repeat(1001)) });
  // Nobody has compared the content, and the site may give a wrong size.
  assert.equal(large.found.outcome, 'perhaps changed');
  assert.match(large.found.reason, /not loaded: it is larger than/);
  assert.equal(large.found.found, undefined);
  assert.deepEqual(large.requests, ['HEAD /gas-2025.pdf', 'GET /gas-2025.pdf']);
  assert.equal(large.loadedBytes, 0);

  const secret = await lookAt(t, { '/gas-2025.pdf': stream(Buffer.alloc(5_000_000)) });
  assert.equal(secret.found.outcome, 'unclear');
  assert.match(secret.found.reason, /larger than/);
  assert.ok(secret.loadedBytes <= 1000);
});

test('a run stops loading at its limit, and the newest files come first', async (t) => {
  const { origin } = await site(t, {
    '/a.pdf': stream('a'.repeat(900)),
    '/b.pdf': stream('b'.repeat(900)),
    '/c.pdf': stream('c'.repeat(900)),
  });
  const of = (id: string, to: string) =>
    release(`${origin}/${id}.pdf`, { id, covers: { from: '2020-01', to } });
  const releases = [of('a', '2023-12'), of('c', '2025-12'), of('b', '2024-12')];
  const result = await checkReleases({ releases, sources: [] }, { ...policy, maxRunBytes: 2000 });
  assert.deepEqual(
    result.files.map(({ release: id, outcome }) => `${id} ${outcome}`),
    ['c changed', 'b changed', 'a unclear'],
  );
  assert.match(result.files[2]?.reason ?? '', /one run loads/);
  assert.ok(result.loadedBytes <= 2000);
});

test('closed places, pages in place of files and replaced files are not requested', async (t) => {
  const { origin, port, requests } = await site(t, {
    '/robots.txt': robots('User-agent: *\nDisallow: /private/'),
    '/prices': file(report),
  });
  const releases = [
    release(`http://localhost:${port}/upload/gas.pdf`, { id: 'closed' }),
    release(`${origin}/private/gas.pdf`, { id: 'private' }),
    release(`${origin}/list`, { id: 'page' }),
    release(`${origin}/prices`, { id: 'old', covers: { from: '2024-01', to: '2024-12' } }),
    release(`${origin}/prices`, { id: 'new' }),
  ];
  const { files } = await checkReleases(
    { releases, sources: [source(origin)] },
    { ...policy, keepOut: [{ host: 'localhost', paths: ['/upload/'] }] },
  );
  const reasons = new Map(files.map(({ release: id, reason }) => [id, reason]));
  assert.equal(reasons.get('closed'), 'the site asks automated tools to stay out');
  assert.match(reasons.get('private') ?? '', /robots\.txt/);
  assert.match(reasons.get('page') ?? '', /gives the page and not the file/);
  assert.match(reasons.get('old') ?? '', /^new is a later version/);
  assert.equal(files.find(({ release: id }) => id === 'new')?.outcome, 'same');
  // The list of files is a page of its own, and it is asked for once.
  assert.deepEqual(requests, ['GET /robots.txt', 'HEAD /prices', 'GET /list']);
});

// ---------- The pages ----------

/** Looks at the page of a source with one release, /files/gas-2025.pdf. */
async function lookOn(
  t: TestContext,
  list: Page,
  {
    limits = {},
    keepOut = [],
  }: { limits?: Partial<ReleasePolicy>; keepOut?: ReleasePolicy['keepOut'] } = {},
) {
  const { origin, requests } = await site(t, {
    '/list': list,
    '/files/gas-2025.pdf': file(report),
  });
  const data = { releases: [release(`${origin}/files/gas-2025.pdf`)], sources: [source(origin)] };
  const result = await checkReleases(data, { ...policy, ...limits, keepOut });
  const [page] = result.pages;
  assert.ok(page);
  return { page, origin, requests, result };
}

const html = (body: string): Page => stream(`<!doctype html><html><body>${body}</body></html>`);

test('a link that looks like the next file is found, and others are left out', async (t) => {
  const { page, origin } = await lookOn(
    t,
    html(`<a href="/files/gas-2025.pdf">2025</a>
      <a href="/files/gas-2026.pdf">Gas &lt;2026&gt;</a>
      <a href="/files/gas-2024.pdf">2024</a>
      <a href="/files/oil-2026.pdf">Oil 2026</a>
      <a href="/other/gas-2026.pdf">Elsewhere</a>
      <a href="/files/gas-2027.html">A page</a>`),
  );
  assert.equal(page.outcome, 'looked at');
  assert.equal(page.reason, '5 links to files, 1 may be new');
  assert.deepEqual(page.next, [
    {
      url: `${origin}/files/gas-2026.pdf`,
      text: 'Gas <2026>',
      period: '2026-12',
      after: 'gas-2025',
    },
  ]);
});

test('a page with thousands of links is read, and one without an end only in part', async (t) => {
  const links = (count: number) =>
    Array.from({ length: count }, (_, index) => `<a href="/x/${index}.pdf">File ${index}</a>`);
  const next = '<a href="/files/gas-2026.pdf">2026</a>';
  const many = await lookOn(t, html([...links(5000), next].join('')), {
    limits: { maxPageBytes: 1_000_000, maxRunBytes: 1_000_000 },
  });
  assert.equal(many.page.reason, '5001 links to files, 1 may be new');

  const endless: Page = (_, response) => {
    response.writeHead(200);
    response.write(next);
    const more = () => {
      while (!response.destroyed && response.write(links(100).join('')));
    };
    response.on('drain', more);
    more();
  };
  const { page, result } = await lookOn(t, endless, { limits: { maxRunBytes: 200_000 } });
  assert.match(page.reason, /1 may be new; only the first 0\.2 MB were read/);
  assert.ok(result.loadedBytes <= 200_000);
});

test('a page that moved, failed or lists nothing is reported', async (t) => {
  const moved = await lookOn(t, redirect('/nowhere'));
  assert.equal(moved.page.outcome, 'unclear');
  assert.match(moved.page.reason, /nothing at the address \(HTTP 404\)/);
  const empty = await lookOn(t, html('<div id="app"></div>'));
  assert.equal(empty.page.outcome, 'unclear');
  assert.match(empty.page.reason, /may load them with a script/);
});

test('a page whose files are closed to automated tools is not requested', async (t) => {
  const { origin, port, requests } = await site(t, {});
  const closed = release(`http://localhost:${port}/upload/gas-2025.pdf`);
  const { pages } = await checkReleases(
    { releases: [closed], sources: [source(origin)] },
    { ...policy, keepOut: [{ host: 'localhost', paths: ['/upload/'] }] },
  );
  assert.equal(pages[0]?.outcome, 'not looked at');
  assert.deepEqual(requests, []);
});

test('a source with one address for every file says that it has no page to look at', async (t) => {
  const { origin } = await site(t, { '/api/prices': file(report) });
  const { pages } = await checkReleases(
    { releases: [release(`${origin}/api/prices`)], sources: [source(origin)] },
    policy,
  );
  assert.equal(pages[0]?.outcome, 'not looked at');
  assert.equal(pages[0]?.reason, 'the publisher replaces the file at the same address');
});

// ---------- The command ----------

async function dataFolder(t: TestContext): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'releases-'));
  t.after(() => rm(folder, { recursive: true }));
  await writeDataFiles(folder, addReleases(makeFiles()));
  return folder;
}

test('the command ends with 0 whatever it finds, and writes nothing', async (t) => {
  const folder = await dataFolder(t);
  const before = { data: await readDataFiles(folder), temporary: await readdir(tmpdir()) };
  const { origin, seen } = await site(t, {
    '/combined.pdf': file('%PDF another'),
    '/crude.pdf': file('x', { 'last-modified': 'Tue, 01 Apr 2025 10:00:00 GMT' }),
  });
  redirectWeb(t, () => origin);
  const { exitCode, output = '' } = await runReleaseCheck([], folder, policy);
  assert.equal(exitCode, 0);
  assert.match(output, /changed {9}test-combined\n {6}https:\/\/publisher\.example\/combined\.pdf/);
  assert.match(
    output,
    /1 changed, 0 perhaps changed, 2 gone, 0 unclear, 1 same, 0 not looked at\./,
  );
  assert.match(output, /kept nothing\.$/);

  const json = await runReleaseCheck(['--json'], folder, policy);
  const result = JSON.parse(json.output ?? '') as { connected: boolean; files: unknown[] };
  assert.equal(result.connected, true);
  assert.equal(result.files.length, 4);

  assert.deepEqual(await readDataFiles(folder), before.data);
  const left = (await readdir(tmpdir())).filter((name) => !before.temporary.includes(name));
  assert.deepEqual(
    left.filter((name) => /releases|pdf/.test(name)),
    [],
  );
  for (const { headers } of seen) {
    assert.equal(headers['user-agent'], 'Mozilla/5.0 (compatible; public-data-check/1.0)');
    assert.doesNotMatch(JSON.stringify(headers), /petroleum|nigeria|github/i);
  }
});

test('without any answer the command ends with 2 and says why', async (t) => {
  const folder = await dataFolder(t);
  const nobody = `http://127.0.0.1:${await closedPort()}`;
  redirectWeb(t, () => nobody);
  const { exitCode, error, output } = await runReleaseCheck(['--json'], folder, policy);
  assert.equal(exitCode, 2);
  assert.match(error ?? '', /no connection to the web/);
  assert.equal((JSON.parse(output ?? '') as { connected: boolean }).connected, false);
});

test('an unknown option and switched off certificate checks stop the command', async (t) => {
  const folder = await dataFolder(t);
  t.mock.method(globalThis, 'fetch', () => assert.fail('it made a request'));
  const option = await runReleaseCheck(['--write'], folder, policy);
  assert.equal(option.exitCode, 2);
  assert.match(option.error ?? '', /Usage: npm run check:releases/);
  const unsafe = await runReleaseCheck([], folder, policy, { NODE_TLS_REJECT_UNAUTHORIZED: '0' });
  assert.equal(unsafe.exitCode, 2);
  assert.match(unsafe.error ?? '', /certificate/);
});

test('the limits are the ones that the project has set itself', () => {
  assert.equal(releasePolicy.maxFileBytes, 52_428_800);
  assert.equal(releasePolicy.maxRunBytes, 209_715_200);
  assert.ok(releasePolicy.pauseMs >= 1000);
  assert.ok(releasePolicy.keepOut.length >= 7);
});

test('a project without releases says so', () => {
  assert.equal(
    formatReleases({ files: [], pages: [], loadedBytes: 0 }),
    'There are no records in data/releases/.',
  );
});
