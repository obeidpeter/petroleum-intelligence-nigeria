import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer as createSecureServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { keepOut, linkPolicy } from '../../../scripts/check-links.config.ts';
import { root } from '../../../scripts/lib/bundle.ts';
import { runLinkCheck } from '../../../scripts/lib/check-links-command.ts';
import {
  checkLinks,
  collectAddresses,
  formatResults,
  newlyDead,
  recordResults,
  type LinkResult,
} from '../../../scripts/lib/check-links.ts';
import { describeFailure, requireCertificateChecks } from '../../../scripts/lib/http.ts';
import { isKeptOut, type VisitPolicy } from '../../../scripts/lib/visitor.ts';
import { readDataFiles } from '../../../src/data/load.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { addReleases, change, makeFiles, writeDataFiles } from '../../fixtures/data.ts';
import { closedPort, listen } from '../../fixtures/http.ts';
import { answer, redirect, redirectWeb, robots, site, type Page } from '../../fixtures/site.ts';

const policy: VisitPolicy = { keepOut: [], pauseMs: 0, maxPauseMs: 60_000, timeoutMs: 2000 };

const check = (urls: string[], changes: Partial<VisitPolicy> = {}) =>
  checkLinks(
    urls.map((url) => ({ url, usedBy: ['sources/test.json url'] })),
    { ...policy, ...changes },
  );
async function checkOne(url: string, changes?: Partial<VisitPolicy>): Promise<LinkResult> {
  const [result] = await check([url], changes);
  assert.ok(result);
  return result;
}
/** The milliseconds between the end of each request and the start of the next. */
const pauses = (times: { start: number; end: number }[]) =>
  times.slice(1).map(({ start }, index) => start - (times[index]?.end ?? NaN));
const pageRequests = (requests: string[]) =>
  requests.filter((request) => !request.endsWith('/robots.txt'));

// ---------- Visiting ----------

test('a page that works takes one HEAD request, with a neutral name', async (t) => {
  const { origin, requests, seen } = await site(t, { '/page': answer(200) });
  const result = await checkOne(`${origin}/page`);
  assert.equal(result.outcome, 'ok');
  assert.equal(result.status, 200);
  assert.equal(result.reason, undefined);
  assert.deepEqual(requests, ['GET /robots.txt', 'HEAD /page']);
  for (const { headers } of seen) {
    assert.equal(headers['user-agent'], 'Mozilla/5.0 (compatible; public-data-check/1.0)');
    assert.equal(headers['referer'], undefined);
    assert.equal(headers['from'], undefined);
    assert.doesNotMatch(JSON.stringify(headers), /petroleum|nigeria|github/i);
  }
});

test('a chain of redirects is followed and reported', async (t) => {
  const { origin } = await site(t, {
    '/old': redirect('/newer'),
    '/newer': redirect('/new#part', 302),
    '/new': answer(200),
    '/gone': redirect('/nowhere'),
  });
  const result = await checkOne(`${origin}/old`);
  assert.equal(result.outcome, 'ok');
  assert.deepEqual(result.redirects, [`${origin}/newer`, `${origin}/new`]);
  const gone = await checkOne(`${origin}/gone`);
  assert.equal(gone.outcome, 'dead');
  assert.deepEqual(gone.redirects, [`${origin}/nowhere`]);
});

test('redirects without an end, a target or a web address are unreachable', async (t) => {
  const { origin, requests } = await site(t, {
    '/circle': redirect('/circle'),
    '/broken': redirect('http://['),
    '/mail': redirect('mailto:someone@site.example'),
    '/nothing': answer(302),
  });
  assert.match((await checkOne(`${origin}/circle`)).reason ?? '', /without end/);
  assert.equal(requests.filter((request) => request === 'HEAD /circle').length, 11);
  for (const path of ['/broken', '/mail', '/nothing'])
    assert.equal((await checkOne(origin + path)).outcome, 'unreachable', path);
});

test('404 and 410 are dead once a GET has confirmed them', async (t) => {
  const { origin, requests } = await site(t, { '/withdrawn': answer(410) });
  assert.equal((await checkOne(`${origin}/missing`)).outcome, 'dead');
  assert.equal((await checkOne(`${origin}/withdrawn`)).outcome, 'dead');
  assert.deepEqual(pageRequests(requests), [
    'HEAD /missing',
    'GET /missing',
    'HEAD /withdrawn',
    'GET /withdrawn',
  ]);
});

test('401 and 403 are accepted at once and do not count as dead', async (t) => {
  const { origin, requests } = await site(t, { '/a': answer(401), '/b': answer(403) });
  for (const [path, status] of [
    ['/a', 401],
    ['/b', 403],
  ] as const) {
    const result = await checkOne(origin + path);
    assert.equal(result.outcome, 'unreachable');
    assert.equal(result.status, status);
    assert.match(result.reason ?? '', /refused an automated check/);
  }
  assert.deepEqual(pageRequests(requests), ['HEAD /a', 'HEAD /b']);
});

test('after 429 the host gets no further request', async (t) => {
  const { origin, requests } = await site(t, { '/a': answer(429), '/b': answer(200) });
  const [first, second] = await check([`${origin}/a`, `${origin}/b`]);
  assert.equal(first?.outcome, 'unreachable');
  assert.equal(first?.status, 429);
  assert.equal(second?.outcome, 'not checked');
  assert.match(second?.reason ?? '', /fewer requests/);
  assert.deepEqual(pageRequests(requests), ['HEAD /a']);
});

test('a site that refuses HEAD gets a GET for the first bytes only', async (t) => {
  let range: string | undefined;
  const headRefused: Page = (request, response) => {
    if (request.method === 'HEAD') return void response.writeHead(405).end();
    range = request.headers.range;
    // Ignores the range and never stops sending.
    response.writeHead(200);
    const send = () => {
      while (!response.destroyed && response.write('x'.repeat(65536)));
    };
    response.on('drain', send);
    send();
  };
  const { origin, requests } = await site(t, { '/file': headRefused });
  const result = await checkOne(`${origin}/file`);
  assert.equal(result.outcome, 'ok');
  assert.equal(range, 'bytes=0-1023');
  assert.deepEqual(pageRequests(requests), ['HEAD /file', 'GET /file']);
});

test('a server error is unreachable and not dead', async (t) => {
  const { origin } = await site(t, { '/page': answer(503) });
  const result = await checkOne(`${origin}/page`);
  assert.equal(result.outcome, 'unreachable');
  assert.match(result.reason ?? '', /HTTP 503/);
});

test('a site that does not answer is tried twice and then given up', async (t) => {
  const { origin, requests } = await site(t, { '/slow': () => {} });
  const result = await checkOne(`${origin}/slow`, { timeoutMs: 150 });
  assert.equal(result.outcome, 'unreachable');
  assert.equal(result.reason, 'it did not answer in time');
  assert.deepEqual(pageRequests(requests), ['HEAD /slow', 'GET /slow']);
});

test('a site that does not answer twice in a row is left alone, and its links are not recorded', async (t) => {
  const slow = () => {};
  const { origin, requests } = await site(t, { '/a': slow, '/b': answer(200), '/c': slow });
  const urls = ['a', 'b', 'c', 'd', 'e'].map((path) => `${origin}/${path}`);
  const pages = await site(t, { '/a': slow, '/b': slow });
  const results = await check(
    [...urls, ...['a', 'b', 'c'].map((path) => `http://localhost:${pages.port}/${path}`)],
    { timeoutMs: 150 },
  );
  // An answer in between starts the count again.
  assert.ok(requests.includes('HEAD /e'));
  assert.deepEqual(pageRequests(pages.requests), ['HEAD /a', 'GET /a', 'HEAD /b', 'GET /b']);
  const last = results.at(-1);
  assert.equal(last?.outcome, 'unreachable');
  assert.equal(last?.isSkipped, true);

  const folder = await dataFolder(t);
  const skipped = result('oil', { outcome: 'unreachable', reason: 'no request', isSkipped: true });
  assert.deepEqual(await recordResults(folder, [skipped], '2025-05-01'), []);
});

test('one lost connection does not matter', async (t) => {
  let first = true;
  const { origin } = await site(t, {
    '/page': (request, response) => {
      if (!first) return answer(200)(request, response);
      first = false;
      request.socket.destroy();
    },
  });
  assert.equal((await checkOne(`${origin}/page`)).outcome, 'ok');
});

test('a server that is not there is unreachable', async () => {
  const result = await checkOne(`http://127.0.0.1:${await closedPort()}/`);
  assert.equal(result.outcome, 'unreachable');
  assert.equal(result.reason, 'it refused the connection');
});

test('a certificate that cannot be verified is unreachable, with the reason', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'links-'));
  t.after(() => rm(folder, { recursive: true }));
  const [key, cert] = [join(folder, 'key.pem'), join(folder, 'cert.pem')];
  const args = `req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -keyout ${key} -out ${cert}`;
  try {
    execFileSync('openssl', args.split(' '), { stdio: 'ignore' });
  } catch {
    return t.skip('openssl is not installed');
  }
  let requests = 0;
  const server = createSecureServer(
    { key: await readFile(key), cert: await readFile(cert) },
    (_, response) => {
      requests++;
      response.end();
    },
  );
  const result = await checkOne(`https://127.0.0.1:${await listen(t, server)}/`);
  assert.equal(result.outcome, 'unreachable');
  assert.match(result.reason ?? '', /certificate.*DEPTH_ZERO_SELF_SIGNED_CERT/);
  assert.equal(requests, 0);
});

test('the scripts refuse to run with certificate checking turned off', () => {
  assert.throws(() => requireCertificateChecks({ NODE_TLS_REJECT_UNAUTHORIZED: '0' }), /Unset it/);
  requireCertificateChecks({});
});

test('an unknown failure is described by its code', () => {
  const cause = Object.assign(new Error('something\nlong'), { code: 'EHOSTUNREACH' });
  assert.equal(
    describeFailure(new TypeError('fetch failed', { cause })),
    'the request failed (EHOSTUNREACH)',
  );
});

// ---------- Politeness ----------

test('requests to a host come one at a time, with a pause after each', async (t) => {
  const slowly: Page = (_, response) => void setTimeout(() => response.end(), 30);
  const paths = ['/a', '/b', '/c'];
  const { origin, times } = await site(t, Object.fromEntries(paths.map((path) => [path, slowly])));
  const pauseMs = 60;
  await check(
    paths.map((path) => origin + path),
    { pauseMs },
  );
  assert.equal(times.length, 4);
  // The server may see the end of an answer a moment after the script does.
  for (const pause of pauses(times)) assert.ok(pause >= pauseMs - 5, `a pause of ${pause} ms`);
});

test('requests to a host also wait for each other when they come from several places', async (t) => {
  let open = 0;
  let most = 0;
  const slowly: Page = (_, response) => {
    most = Math.max(most, ++open);
    setTimeout(() => {
      open--;
      response.end();
    }, 30);
  };
  // Two ports are visited side by side, but they belong to one host.
  const sites = [await site(t, { '/a': slowly }), await site(t, { '/a': slowly })];
  const results = await check(sites.map(({ origin }) => `${origin}/a`));
  assert.ok(results.every(({ outcome }) => outcome === 'ok'));
  assert.equal(most, 1);
});

test('the pause is kept after a lost connection too', async (t) => {
  const { origin, times } = await site(t, { '/lost': ({ socket }) => void socket.destroy() });
  await checkOne(`${origin}/lost`, { pauseMs: 60 });
  assert.equal(times.length, 3);
  for (const pause of pauses(times)) assert.ok(pause >= 55, `a pause of ${pause} ms`);
});

test('the real settings are polite', () => {
  assert.equal(linkPolicy.pauseMs, 1000);
  assert.equal(linkPolicy.maxPauseMs, 60_000);
  assert.equal(linkPolicy.timeoutMs, 20_000);
});

test('robots.txt is read once per host, and closed folders are not requested', async (t) => {
  const { origin, requests } = await site(t, {
    '/robots.txt': robots('User-agent: *\nDisallow: /closed/'),
    '/open': answer(200),
    '/moved': redirect('/closed/page'),
  });
  const results = await check(['/open', '/closed/page', '/moved'].map((path) => origin + path));
  assert.deepEqual(
    results.map((result) => result.outcome),
    ['ok', 'not checked', 'not checked'],
  );
  assert.match(results[1]?.reason ?? '', /asks automated tools to stay out \(robots\.txt\)/);
  assert.deepEqual(requests, ['GET /robots.txt', 'HEAD /open', 'HEAD /moved']);
});

test('robots.txt may be a redirect, and an unreadable one closes the site', async (t) => {
  const moved = await site(t, {
    '/robots.txt': redirect('/rules.txt'),
    '/rules.txt': robots('User-agent: *\nDisallow: /'),
  });
  assert.equal((await checkOne(`${moved.origin}/page`)).outcome, 'not checked');
  const broken = await site(t, { '/robots.txt': answer(500), '/page': answer(200) });
  const result = await checkOne(`${broken.origin}/page`);
  assert.equal(result.outcome, 'not checked');
  assert.match(result.reason ?? '', /robots\.txt could not be read \(HTTP 500\)/);
  assert.deepEqual(broken.requests, ['GET /robots.txt']);
});

test('after 429 for robots.txt the host gets no further request', async (t) => {
  const { origin, requests } = await site(t, { '/robots.txt': answer(429), '/page': answer(200) });
  const result = await checkOne(`${origin}/page`);
  assert.equal(result.outcome, 'not checked');
  assert.match(result.reason ?? '', /robots\.txt could not be read \(HTTP 429\)/);
  assert.deepEqual(requests, ['GET /robots.txt']);
});

test('robots.txt may ask for a longer pause, also before the first page', async (t) => {
  const { origin, times } = await site(t, {
    '/robots.txt': robots('User-agent: *\nCrawl-delay: 0.2'),
    '/a': answer(200),
    '/b': answer(200),
  });
  await check([`${origin}/a`, `${origin}/b`]);
  assert.equal(times.length, 3);
  for (const pause of pauses(times)) assert.ok(pause >= 195, `a pause of ${pause} ms`);
});

test('a pause without reason is cut short', async (t) => {
  const { origin } = await site(t, {
    '/robots.txt': robots('User-agent: *\nCrawl-delay: 86400'),
    '/page': answer(200),
  });
  const started = performance.now();
  assert.equal((await checkOne(`${origin}/page`, { maxPauseMs: 20 })).outcome, 'ok');
  assert.ok(performance.now() - started < 5000);
});

test('a place on the list is never requested, not even its robots.txt or after a redirect', async (t) => {
  const closed = await site(t, {});
  const closedOrigin = `http://localhost:${closed.port}`;
  const open = await site(t, { '/moved': redirect(`${closedOrigin}/upload/report.pdf`) });
  const list = [{ host: 'localhost', paths: ['/upload/'] }];
  for (const url of [`${closedOrigin}/upload/report.pdf`, `${open.origin}/moved`]) {
    const result = await checkOne(url, { keepOut: list });
    assert.equal(result.outcome, 'not checked');
    assert.equal(result.reason, 'the site asks automated tools to stay out');
  }
  const rulesMoved = await site(t, {
    '/robots.txt': redirect(`${closedOrigin}/upload/robots.txt`),
  });
  const result = await checkOne(`${rulesMoved.origin}/page`, { keepOut: list });
  assert.equal(result.outcome, 'not checked');
  assert.deepEqual(rulesMoved.requests, ['GET /robots.txt']);
  assert.deepEqual(closed.requests, []);
});

test('the list closes the places that asked for it, however the address is written', () => {
  const closed = [
    'https://www.nuprc.gov.ng/upload/nuprc_reports/report.pdf',
    'https://www.nuprc.gov.ng/api/reports',
    'https://www.nuprc.gov.ng/upload',
    'https://WWW.NUPRC.gov.ng./Upload/report.pdf',
    'https://nuprc.gov.ng/upload/report.pdf',
    'https://www.nuprc.gov.ng../upload/report.pdf',
    'http://www.nuprc.gov.ng/%75pload/report.pdf',
    'https://www.nuprc.gov.ng/%75pload/a%E9.pdf',
    'https://www.nuprc.gov.ng/%75pload/%ZZ',
    'https://www.nuprc.gov.ng/%2575pload/report.pdf',
    'https://www.nuprc.gov.ng/x/..%2fupload/report.pdf',
    'https://www.nuprc.gov.ng/x/%252e%252e%252fupload/report.pdf',
    'https://www.nuprc.gov.ng/upload/..%2freport.pdf',
    'https://www.nuprc.gov.ng/%75pload/..%2freport.pdf',
    'https://www.nuprc.gov.ng//upload/report.pdf',
    'https://www.nuprc.gov.ng/about/../api/reports',
    'https://br2025.nuprc.gov.ng/',
    'https://br2025.nuprc.gov.ng/robots.txt',
    'https://ncdmb.gov.ng/',
    'https://www.ncdmb.gov.ng/services',
    'https://cms1977.nnpcgroup.com/',
    'https://download.geonames.org/export/dump/NG.zip',
    'https://opacrefineries.com/',
    'https://www.yinson.com/',
  ];
  for (const url of closed) assert.equal(isKeptOut(new URL(url), keepOut), true, url);
  const open = [
    'https://www.nuprc.gov.ng/robots.txt',
    'https://www.nuprc.gov.ng/reports/oil-production-report',
    'https://www.nuprc.gov.ng/uploads',
    'https://ogisp.nuprc.gov.ng/upload/x',
  ];
  for (const url of open) assert.equal(isKeptOut(new URL(url), keepOut), false, url);
});

// ---------- The data ----------

test('addresses come from every field, sources first and each once', () => {
  const addresses = collectAddresses({
    'assets/a.json': { evidence: [{ url: 'https://a.example/x' }, { url: 'https://b.example/' }] },
    'layers.json': [{ label: 'See https://c.example/ for more' }],
    'sources/s.json': {
      url: 'https://b.example#page=3',
      terms: { termsUrl: 'https://d.example/terms' },
      gaps: null,
    },
  });
  assert.deepEqual(addresses, [
    { url: 'https://b.example/', usedBy: ['sources/s.json url', 'assets/a.json evidence[1].url'] },
    { url: 'https://d.example/terms', usedBy: ['sources/s.json terms.termsUrl'] },
    { url: 'https://a.example/x', usedBy: ['assets/a.json evidence[0].url'] },
  ]);
});

const result = (id: string, changes: Partial<LinkResult>): LinkResult => ({
  url: `https://publisher.example/${id}`,
  usedBy: [`sources/${id}.json url`],
  outcome: 'ok',
  redirects: [],
  ...changes,
});

test('only a source that worked before counts as newly dead', () => {
  const link = (status: string, id: string) => ({
    url: `https://publisher.example/${id}`,
    link: { status, checkedOn: '2025-01-01' },
  });
  const files = {
    'sources/a.json': link('ok', 'a'),
    'sources/b.json': link('dead', 'b'),
    'sources/c.json': link('unreachable', 'c'),
    'sources/d.json': link('ok', 'd'),
    'assets/e.json': { url: 'https://publisher.example/e' },
  };
  const dead = ['a', 'b', 'c', 'e'].map((id) => result(id, { outcome: 'dead' }));
  assert.deepEqual(newlyDead(files, [...dead, result('d', { outcome: 'unreachable' })]), [
    'sources/a.json',
  ]);
});

async function dataFolder(t: TestContext): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'links-'));
  t.after(() => rm(folder, { recursive: true }));
  await writeDataFiles(folder, makeFiles());
  return folder;
}

test('recording changes the link of the checked sources and nothing else', async (t) => {
  const folder = await dataFolder(t);
  const before = await readDataFiles(folder);
  const written = await recordResults(
    folder,
    [
      result('oil', { outcome: 'dead', reason: 'there is nothing at the address (HTTP 404)' }),
      result('gas', {
        outcome: 'not checked',
        reason: 'the site asks automated tools to stay out',
      }),
    ],
    '2025-05-01',
  );
  assert.deepEqual(written, ['sources/oil.json']);
  const oil = before['sources/oil.json'] as object;
  assert.deepEqual(await readDataFiles(folder), {
    ...before,
    'sources/oil.json': {
      ...oil,
      link: {
        status: 'dead',
        checkedOn: '2025-05-01',
        note: 'There is nothing at the address (HTTP 404).',
      },
    },
  });
});

test('a note follows the result, and one written by hand stays while the status does', async (t) => {
  const folder = await dataFolder(t);
  const record = async (changes: Partial<LinkResult>, checkedOn: string) => {
    await recordResults(folder, [result('oil', changes)], checkedOn);
    return ((await readDataFiles(folder))['sources/oil.json'] as Entity.Source).link;
  };
  assert.deepEqual(
    await record({ redirects: ['https://new.example/oil?session=1#top'] }, '2025-05-01'),
    { status: 'ok', checkedOn: '2025-05-01', note: 'Redirects to https://new.example/oil' },
  );
  assert.deepEqual(await record({}, '2025-05-02'), { status: 'ok', checkedOn: '2025-05-02' });

  const files = makeFiles();
  const note = 'The page needs a moment to load.';
  change<Entity.Source>(files, 'sources/oil.json', (source) => (source.link.note = note));
  await writeDataFiles(folder, files);
  assert.deepEqual(await record({}, '2025-05-03'), { status: 'ok', checkedOn: '2025-05-03', note });
  const slow = { outcome: 'unreachable', reason: 'it did not answer in time' } as const;
  assert.equal((await record(slow, '2025-05-04')).note, 'It did not answer in time.');
  assert.deepEqual(await record({}, '2025-05-05'), { status: 'ok', checkedOn: '2025-05-05' });
});

test('the table shows problems first, where they are used, and a count', () => {
  const text = formatResults([
    result('fine', { status: 200, redirects: ['https://new.example/'] }),
    result('closed', {
      outcome: 'not checked',
      reason: 'the site asks automated tools to stay out',
    }),
    result('gone', { outcome: 'dead', status: 404, reason: 'there is nothing at the address' }),
  ]);
  assert.match(text, /gone[^]*closed[^]*fine/);
  assert.match(text, /not checked: the site asks automated tools to stay out/);
  assert.match(text, /in sources\/gone\.json url/);
  assert.match(text, /redirects to https:\/\/new\.example\//);
  assert.match(text, /1 dead, 0 unreachable, 1 not checked, 1 ok\.$/);
});

// ---------- The command ----------

/** The made-up data uses nine addresses. Five of them are sources, four from one publisher. */
const allPages = {
  ...Object.fromEntries(
    ['oil', 'gas', 'borders', 'registry'].map((id) => [`/${id}`, answer(200)] as const),
  ),
  '/licenses/by/4.0/': answer(200),
  '/': answer(200),
  '/file': answer(200),
  '/alpha': answer(200),
  '/reports': answer(200),
};
const linkOf = async (folder: string, id: string) =>
  ((await readDataFiles(folder))[`sources/${id}.json`] as Entity.Source).link;
const texts = async (folder: string) =>
  JSON.stringify(
    await Promise.all(
      Object.keys(await readDataFiles(folder)).map((path) => readFile(join(folder, path), 'utf8')),
    ),
  );

test('the command ends with 1 only when a link that worked is dead now', async (t) => {
  const folder = await dataFolder(t);
  const { origin } = await site(t, { ...allPages, '/oil': answer(404) });
  redirectWeb(t, () => origin);
  const first = await runLinkCheck(['--write'], folder, policy);
  assert.equal(first.exitCode, 1);
  assert.match(first.output ?? '', /1 dead, 0 unreachable, 0 not checked, 8 ok\./);
  assert.match(first.output ?? '', /dead now: sources\/oil\.json\./);
  assert.match(first.output ?? '', /Updated 5 files/);
  assert.equal((await linkOf(folder, 'oil')).status, 'dead');
  // The next run finds the same link dead, which is no news.
  const second = await runLinkCheck([], folder, policy);
  assert.equal(second.exitCode, 0);
  assert.match(second.output ?? '', /^dead /m);
});

test('without --write the command changes no file', async (t) => {
  const folder = await dataFolder(t);
  const before = await texts(folder);
  const { origin } = await site(t, { ...allPages, '/oil': answer(404) });
  redirectWeb(t, () => origin);
  const { exitCode, output = '' } = await runLinkCheck(['--json'], folder, policy);
  assert.equal(exitCode, 1);
  const report = JSON.parse(output) as Record<string, unknown[]>;
  assert.equal(report['connected'], true);
  assert.deepEqual(report['newlyDead'], ['sources/oil.json']);
  assert.deepEqual(report['written'], []);
  assert.equal(report['results']?.length, 9);
  assert.equal(await texts(folder), before);
});

test('the files of the releases can be left to the other command', async (t) => {
  const folder = await dataFolder(t);
  await writeDataFiles(folder, addReleases(makeFiles()));
  const { origin, requests } = await site(t, allPages);
  redirectWeb(t, () => origin);
  await runLinkCheck(['--skip-releases'], folder, policy);
  assert.equal(pageRequests(requests).filter((request) => /\.pdf$/.test(request)).length, 0);
  assert.ok(requests.includes('HEAD /oil'));
  await runLinkCheck([], folder, policy);
  assert.ok(requests.includes('HEAD /combined.pdf'));
});

test('a computer without a connection records nothing and says so', async (t) => {
  const folder = await dataFolder(t);
  const before = await texts(folder);
  const { origin } = await site(t, allPages);
  const nowhere = `http://127.0.0.1:${await closedPort()}`;
  // Nothing answers, or one site of five, such as one inside the same network.
  for (const reachable of ['', 'operator.example']) {
    t.mock.restoreAll();
    redirectWeb(t, ({ hostname }) => (hostname === reachable ? origin : nowhere));
    const { exitCode, output, error } = await runLinkCheck(['--write'], folder, policy);
    assert.equal(exitCode, 2);
    assert.match(output ?? '', /it refused the connection/);
    assert.match(error ?? '', /no connection to the web.*NODE_USE_ENV_PROXY=1/);
    assert.equal(await texts(folder), before);
  }
});

test('one large site that does not answer is recorded as unreachable', async (t) => {
  const folder = await dataFolder(t);
  const { origin } = await site(t, allPages);
  const nowhere = `http://127.0.0.1:${await closedPort()}`;
  redirectWeb(t, ({ hostname }) => (hostname === 'publisher.example' ? nowhere : origin));
  assert.equal((await runLinkCheck(['--write'], folder, policy)).exitCode, 0);
  const { status, note } = await linkOf(folder, 'oil');
  assert.deepEqual({ status, note }, { status: 'unreachable', note: 'It refused the connection.' });
});

test('the command makes no request when it is not used correctly', async (t) => {
  const folder = await dataFolder(t);
  const { origin, requests } = await site(t, allPages);
  redirectWeb(t, () => origin);
  const env = { NODE_TLS_REJECT_UNAUTHORIZED: '0' };
  const unsafe = await runLinkCheck([], folder, policy, env);
  assert.equal(unsafe.exitCode, 2);
  assert.match(unsafe.error ?? '', /turns certificate checking off/);
  const wrong = await runLinkCheck(['--fast'], folder, policy);
  assert.equal(wrong.exitCode, 2);
  assert.match(wrong.error ?? '', /--fast[^]*Usage: npm run check:links/);
  await rm(join(folder, 'site.json'));
  assert.match((await runLinkCheck([], folder, policy)).error ?? '', /site\.json/);
  assert.deepEqual(requests, []);

  const script = [`${root}scripts/check-links.ts`, '--fast'];
  const { status, stderr } = spawnSync(process.execPath, script, { encoding: 'utf8' });
  assert.equal(status, 2);
  assert.match(stderr, /Usage: npm run check:links/);
});
