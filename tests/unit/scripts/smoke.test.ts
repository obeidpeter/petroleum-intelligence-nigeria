import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import type { IncomingMessage, RequestListener } from 'node:http';
import test, { type TestContext } from 'node:test';
import { promisify } from 'node:util';
import { root } from '../../../scripts/lib/bundle.ts';
import { handChecks } from '../../../scripts/lib/hand-checks.ts';
import {
  exitCode,
  formatCheck,
  smoke,
  type SmokeOptions,
  type SmokeReport,
} from '../../../scripts/lib/smoke.ts';
import type { AskResponse, Block } from '../../../src/assistant/contract.ts';
import type { Dataset } from '../../../src/shared/types.ts';
import { makeDataset } from '../../fixtures/data.ts';
import { closedPort, listenHttp } from '../../fixtures/http.ts';

const dataset = makeDataset();
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'",
  'X-Content-Type-Options': 'nosniff',
};

interface Reply {
  status: number;
  headers: Record<string, string>;
  body: string;
}
type Site = (request: IncomingMessage) => Reply;

const reply = (
  type: string,
  body: string,
  { status = 200, cache = 'no-store', ...headers }: Record<string, string | number> = {},
): Reply => ({
  status: Number(status),
  headers: { ...securityHeaders, 'content-type': type, 'cache-control': String(cache), ...headers },
  body,
});
const json = (value: unknown, options?: Record<string, string | number>) =>
  reply('application/json', JSON.stringify(value), options);
const html = (body: string, options?: Record<string, string | number>) =>
  reply('text/html; charset=utf-8', body, options);
const forever = { cache: 'public, max-age=31536000, immutable' };

const siteName = '<meta name="application-name" content="Petroleum Intelligence Nigeria"/>';
const page = `<!doctype html><title>The newest figures</title>${siteName}
  <link rel="canonical" href="/elsewhere"><link rel="stylesheet" href="/assets/app-1.css" />
  <script type="module" src="/assets/app-2.js"></script>`;
/** The month of the newest figure, and the figure as the assistant should give it. */
const stat = {
  type: 'stat',
  label: 'Oil and condensate',
  value: 1100,
  unit: 'kb/d',
  period: '2025-02',
} as const satisfies Block;
const answer: AskResponse = {
  kind: 'answer',
  title: 'Oil and condensate, February 2025',
  interpretation: 'Oil and condensate, February 2025.',
  query: {
    intent: 'series',
    operation: 'point',
    measures: ['combined'],
    periods: ['2025-02'],
    entities: [],
  },
  blocks: [stat, { type: 'text', label: 'What it covers', text: 'All of it.' }],
  citations: [
    {
      id: 'oil',
      title: 'Oil report',
      url: dataset.sources['oil']?.url ?? '',
      period: '2025',
      checkedOn: '2025-04-02',
    },
  ],
  links: [],
};

/** A page of another kind, with a stylesheet of its own. */
const stateAddress = '/states/somewhere';
const statePage = html(
  `<title>Somewhere</title>${siteName}<link rel="stylesheet" href="/assets/state-1.css"/><h1>Somewhere</h1>`,
);
const newest = (id: string) =>
  dataset.metrics[id]?.rows.findLast(({ value }) => value !== null)?.period;
const filesOf = (path: string) => ({
  json: `/data/v1/${path}.json`,
  csv: `/data/v1/${path}.csv`,
});
const fileIndex = {
  derived: [{ id: 'share', files: filesOf('derived/share') }],
  tables: [{ id: 'mix', files: filesOf('tables/mix') }],
  series: Object.keys(dataset.metrics).map((id) => ({
    id,
    files: filesOf(`series/${id}`),
  })),
};

/** What a site that works answers. */
const pages: Record<string, Reply> = {
  'GET /': html(page),
  'GET /about': html(`<title>About</title>${siteName}<h1>About</h1>`, { cache: 'no-cache' }),
  'GET /About/': reply('', '', { status: 308, location: '/about' }),
  'GET /feed.xml': reply('application/atom+xml; charset=UTF-8', '<feed/>'),
  'GET /assets/app-1.css': reply('text/css', 'p{}', forever),
  'GET /assets/app-2.js': reply('text/javascript; charset=utf-8', 'run()', {
    ...forever,
    'content-encoding': 'identity',
  }),
  [`GET ${stateAddress}`]: statePage,
  'GET /assets/state-1.css': reply('text/css', 'h1{}', forever),
  'GET /data/public.json': json(dataset),
  'GET /data/v1/index.json': json(fileIndex),
  ...Object.fromEntries(
    fileIndex.series.flatMap(({ id, files }) => [
      [`GET ${files.json}`, json({ rows: [{ period: newest(id) }] })],
      [`GET ${files.csv}`, reply('text/csv; charset=utf-8', `Month\n${newest(id)}\n`)],
    ]),
  ),
  'GET /data/v1/derived/share.csv': reply('text/csv', 'Month'),
  'GET /data/v1/tables/mix.csv': reply('text/csv', 'State'),
  'GET /api/find?q=Oil%20and%20condensate': json({ results: [{ name: 'Oil and condensate' }] }),
  'POST /data/public.json': json({}, { status: 405, allow: 'GET, HEAD' }),
  'GET /api/permissions': json({ role: 'public-data viewer' }),
  'GET /api/restricted-check': json({ error: 'No' }, { status: 403 }),
  'POST /api/ask': json(answer),
  'GET /api/ask': json({}, { status: 405, allow: 'POST' }),
  'GET /healthz': json({ status: 'ok', version: 'abc123' }),
  'GET /no-such-page-for-a-check': html(`${siteName}Not found`, { status: 404 }),
  'GET /api/no-such-address-for-a-check': json({}, { status: 404 }),
};
const goodSite: Site = ({ method, url }) => pages[`${method} ${url}`] ?? json({}, { status: 404 });

async function serve(t: TestContext, site: Site, seen: IncomingMessage[] = []): Promise<URL> {
  const listener: RequestListener = (request, response) => {
    seen.push(request);
    const { status, headers, body } = site(request);
    response.writeHead(status, headers).end(body);
  };
  return new URL(`http://127.0.0.1:${await listenHttp(t, listener)}`);
}
const run = async (address: URL, options: Partial<SmokeOptions> = {}): Promise<SmokeReport> =>
  smoke({
    address,
    expected: dataset.metrics,
    pages: ['/', '/about', stateAddress],
    securityHeaders,
    pauseMs: 0,
    ...options,
  });
const failures = ({ checks }: SmokeReport) => checks.filter((check) => check.verdict === 'fail');

test('a site that works passes every check', async (t) => {
  const seen: IncomingMessage[] = [];
  const report = await run(await serve(t, goodSite, seen), { expectVersion: 'abc123' });
  assert.deepEqual(
    report.checks.filter((check) => check.verdict !== 'pass'),
    [],
  );
  assert.equal(exitCode(report), 0);
  const { detail } = report.checks.find((check) => check.name.startsWith('Assistant')) ?? {};
  assert.match(detail ?? '', /What was Oil and condensate in February 2025\?.*1,100\.00 kb\/d/);
  for (const { headers } of seen) {
    assert.equal(headers['user-agent'], 'Mozilla/5.0 (compatible; public-data-check/1.0)');
    assert.equal(headers['oai-sites-authorization'], undefined);
  }
  // Only the two requests that try it carry an identity, and it is an obviously made-up one.
  const identities = seen.map((request) => request.headers['oai-authenticated-user-id']);
  assert.deepEqual(identities.filter(Boolean), Array(2).fill('made-up-id-for-a-check'));
});

test('a right answer passes in either unit of a figure, and beside other figures', async (t) => {
  const headline: Block = { ...stat, value: 1.1, unit: 'm b/d' };
  const before: Block = { ...stat, value: 1000, period: '2025-01' };
  const { period, ...withoutMonth } = stat;
  assert.equal(period, answer.query.periods[0]);
  for (const blocks of [[headline], [before, stat], [before, headline], [withoutMonth]]) {
    const address = await serve(t, (request) =>
      request.method === 'POST' && request.url === '/api/ask'
        ? json({ ...answer, blocks })
        : goodSite(request),
    );
    assert.deepEqual(failures(await run(address)), [], JSON.stringify(blocks));
  }
});

const shorter = makeDataset();
shorter.metrics['combined']?.rows.pop();
const withDataset = (edit: (metrics: Dataset['metrics']) => unknown): Reply => {
  const changed = makeDataset();
  edit(changed.metrics);
  return json(changed);
};
const says = (changes: Partial<typeof stat> | Record<string, unknown>) =>
  json({ ...answer, blocks: [{ ...stat, ...changes }] });
const about = (query: Partial<AskResponse['query']>) =>
  json({ ...answer, query: { ...answer.query, ...query } });
const withoutCsp = (path: string): Reply => {
  const { headers, ...others } = pages[path] as Reply;
  const kept = Object.entries(headers).filter(([name]) => name !== 'Content-Security-Policy');
  return { ...others, headers: Object.fromEntries(kept) };
};
const altered = (original: Reply, headers: Record<string, string>): Reply => ({
  ...original,
  headers: { ...original.headers, ...headers },
});

/** One fault each, with the only check that should notice it and what it should say. */
const faults: [fault: string, path: string, reply: Reply, check: string, detail: RegExp][] = [
  ['an error page', 'GET /', html(page, { status: 500 }), 'Page loads', /HTTP 500 and not 200/],
  ['a page as text', 'GET /', reply('text/plain', page), 'Page loads', /"text\/plain"/],
  [
    'another site',
    'GET /',
    html(page.replace('Petroleum', 'Parked')),
    'Page loads',
    /does not name the site/,
  ],
  [
    'the start page for every address',
    'GET /about',
    html(page.replace('</title>', '</title><h1>Start</h1>')),
    'Pages have their own addresses',
    /\/about gives the same page/,
  ],
  [
    'another page of another site',
    'GET /about',
    html('<h1>Parked</h1>'),
    'Pages have their own addresses',
    /\/about is not a page of the site/,
  ],
  [
    'an address with two spellings',
    'GET /About/',
    html(`${siteName}<h1>About</h1>`),
    'Pages have their own addresses',
    /\/About\/ gives HTTP 200/,
  ],
  [
    'another spelling that leads to another site',
    'GET /About/',
    reply('', '', { status: 308, location: '//other.example/about' }),
    'Pages have their own addresses',
    /Location: \/\/other\.example/,
  ],
  [
    'a feed that is a page',
    'GET /feed.xml',
    html(page),
    'Pages have their own addresses',
    /\/feed\.xml has the type "text\/html"/,
  ],
  [
    'a missing script',
    'GET /assets/app-2.js',
    json({}, { ...forever, status: 404 }),
    'Assets load',
    /app-2\.js gives HTTP 404/,
  ],
  [
    'the page in place of a script',
    'GET /assets/app-2.js',
    html(page, forever),
    'Assets load',
    /app-2\.js has the type "text\/html"/,
  ],
  [
    'an empty stylesheet',
    'GET /assets/app-1.css',
    reply('text/css', '', forever),
    'Assets load',
    /empty/,
  ],
  [
    'assets that are never kept',
    'GET /assets/app-1.css',
    reply('text/css', 'p{}'),
    'Assets are cacheable',
    /no-store/,
  ],
  [
    'assets that are kept for a minute',
    'GET /assets/app-1.css',
    reply('text/css', 'p{}', { cache: 'public, max-age=60' }),
    'Assets are cacheable',
    /max-age=60/,
  ],
  [
    'a kind of page that is missing',
    `GET ${stateAddress}`,
    html(`${siteName}Not found`, { status: 404 }),
    'Every kind of page opens',
    /\/states\/somewhere gives HTTP 404/,
  ],
  [
    'one page at two addresses',
    `GET ${stateAddress}`,
    html(page.replace('</title>', '</title><h1>Start</h1>')),
    'Every kind of page opens',
    /\/states\/somewhere gives the same page as \//,
  ],
  [
    'a kind of page without its stylesheet',
    'GET /assets/state-1.css',
    html(page, { status: 404 }),
    'Every kind of page opens',
    /state-1\.css gives HTTP 404/,
  ],
  [
    'a series without its files',
    'GET /data/v1/index.json',
    json({ ...fileIndex, series: fileIndex.series.slice(1) }),
    'Files to download',
    /does not name the files of "/,
  ],
  [
    'an old file to download',
    'GET /data/v1/series/combined.csv',
    reply('text/csv', 'Month\n2024-12\n'),
    'Files to download',
    /combined\.csv has no figure for 2025-/,
  ],
  [
    'a file to download that is a page',
    'GET /data/v1/series/combined.json',
    html(page),
    'Files to download',
    /combined\.json has the type "text\/html"/,
  ],
  [
    'a table that is missing',
    'GET /data/v1/tables/mix.csv',
    json({}, { status: 404 }),
    'Files to download',
    /mix\.csv gives HTTP 404/,
  ],
  [
    'a search that finds nothing',
    'GET /api/find?q=Oil%20and%20condensate',
    json({ results: [] }),
    'The search finds a series',
    /does not find "Oil and condensate"/,
  ],
  [
    'an old page from a cache on the way',
    'GET /',
    html(page, { age: 30 }),
    'Pages and answers are not stored',
    /\/ came from a cache/,
  ],
  [
    'answers that may be stored',
    'GET /api/permissions',
    json({ role: 'public-data viewer' }, { cache: 'public, max-age=60' }),
    'Pages and answers are not stored',
    /\/api\/permissions has "Cache-Control: public/,
  ],
  [
    'a page from a cache on the way',
    'GET /',
    html(page, { 'cf-cache-status': 'HIT' }),
    'Pages and answers are not stored',
    /came from a cache/,
  ],
  [
    'a security header that is lost',
    'GET /data/public.json',
    withoutCsp('GET /data/public.json'),
    'Security headers',
    /^Content-Security-Policy is missing on \/data\/public\.json\.$/,
  ],
  [
    'a security header that is changed',
    'GET /',
    altered(html(page), { 'Content-Security-Policy': "default-src 'self' https://x.example" }),
    'Security headers',
    /x\.example/,
  ],
  [
    'data without the last month',
    'GET /data/public.json',
    json(shorter),
    'Published data',
    /"combined" differs.*2025-03 missing/,
  ],
  [
    'data with a month too many',
    'GET /data/public.json',
    withDataset((metrics) =>
      metrics['crude']?.rows.push({ period: '2025-04', value: null, status: 'missing' }),
    ),
    'Published data',
    /"crude" differs.*2025-04 extra/,
  ],
  [
    'data with a month twice',
    'GET /data/public.json',
    withDataset(({ gas }) =>
      gas?.rows.unshift({ period: '2025-01', value: 200, status: 'reported' }),
    ),
    'Published data',
    /"gas" differs.*2025-01 listed twice/,
  ],
  [
    'data without a series',
    'GET /data/public.json',
    withDataset((metrics) => delete metrics['gas']),
    'Published data',
    /"gas" differs.*it is missing/,
  ],
  [
    'data with an unknown series',
    'GET /data/public.json',
    withDataset((metrics) => (metrics['water'] = makeDataset().metrics['gas']!)),
    'Published data',
    /no series "water"/,
  ],
  [
    'data in another unit',
    'GET /data/public.json',
    withDataset((metrics) => (metrics['gas']!.unit = 'BSCF')),
    'Published data',
    /its unit is BSCF and not MMSCF/,
  ],
  [
    'another figure in the data',
    'GET /data/public.json',
    withDataset((metrics) => (metrics['crude']!.rows[0]!.value = 2700)),
    'Published data',
    /"crude" differs.*2025-01 has 2700 and not 900/,
  ],
  [
    'a figure where data/ has none',
    'GET /data/public.json',
    withDataset((metrics) => (metrics['crude']!.rows[2]!.value = 5)),
    'Published data',
    /2025-03 has 5 and not no figure/,
  ],
  [
    'another figure in the answer',
    'POST /api/ask',
    says({ value: 1000 }),
    'Assistant answers with a published figure',
    /should give 1,100\.00 kb\/d.*with 1000 kb\/d for February 2025/,
  ],
  [
    'the right figure in another unit',
    'POST /api/ask',
    says({ unit: 'barrels a year' }),
    'Assistant answers with a published figure',
    /with 1100 barrels a year for February 2025/,
  ],
  [
    'another figure in the larger unit',
    'POST /api/ask',
    says({ value: 1.2, unit: 'm b/d' }),
    'Assistant answers with a published figure',
    /with 1\.2 m b\/d for February 2025/,
  ],
  [
    'a figure of another month',
    'POST /api/ask',
    says({ period: '2025-01' }),
    'Assistant answers with a published figure',
    /without a figure for February 2025/,
  ],
  [
    'a figure that only a sentence has',
    'POST /api/ask',
    json({ ...answer, blocks: [{ type: 'text', label: '', text: 'It was 1,100.00 kb/d.' }] }),
    'Assistant answers with a published figure',
    /without a figure for February 2025/,
  ],
  [
    'two figures and neither with its month',
    'POST /api/ask',
    json({
      ...answer,
      blocks: [1000, 1100].map((value) => ({ type: 'stat', value, unit: 'kb/d' })),
    }),
    'Assistant answers with a published figure',
    /without a figure for February 2025/,
  ],
  [
    'an answer without its source',
    'POST /api/ask',
    json({ ...answer, citations: [] }),
    'Assistant answers with a published figure',
    /without its source https:/,
  ],
  [
    'an answer with another source',
    'POST /api/ask',
    json({ ...answer, citations: [{ ...answer.citations[0], url: 'https://other.example/' }] }),
    'Assistant answers with a published figure',
    /without its source https:/,
  ],
  [
    'a question that comes back',
    'POST /api/ask',
    json({ ...answer, kind: 'clarify' }),
    'Assistant answers with a published figure',
    /of the kind "clarify"/,
  ],
  [
    'an answer in an unknown form',
    'POST /api/ask',
    json({ ...answer, blocks: 'x' }),
    'Assistant answers with a published figure',
    /unexpected form/,
  ],
  [
    'an answer with an empty block',
    'POST /api/ask',
    json({ ...answer, blocks: [null] }),
    'Assistant answers with a published figure',
    /unexpected form/,
  ],
  [
    'an answer without a list of sources',
    'POST /api/ask',
    json({ ...answer, citations: undefined }),
    'Assistant answers with a published figure',
    /unexpected form/,
  ],
  [
    'an answer about another month',
    'POST /api/ask',
    about({ periods: ['2025-01'] }),
    'Assistant answers with a published figure',
    /about 2025-01/,
  ],
  [
    'an answer about more than the month',
    'POST /api/ask',
    about({ periods: ['2025-01', '2025-02'] }),
    'Assistant answers with a published figure',
    /about 2025-01,2025-02/,
  ],
  [
    'an answer about another series',
    'POST /api/ask',
    about({ measures: ['crude'] }),
    'Assistant answers with a published figure',
    /another series/,
  ],
  [
    'an answer without what it is about',
    'POST /api/ask',
    json({ title: 'Hello', kind: 'answer' }),
    'Assistant answers with a published figure',
    /another series/,
  ],
  [
    'an answer in the form of an error',
    'POST /api/ask',
    json({ error: 'x' }),
    'Assistant answers with a published figure',
    /of the kind "none"/,
  ],
  [
    'data without the source of a figure',
    'GET /data/public.json',
    json({ ...dataset, sources: {} }),
    'Assistant answers with a published figure',
    /does not name the source of "combined"/,
  ],
  [
    'an assistant that breaks',
    'POST /api/ask',
    json({ error: 'x' }, { status: 500 }),
    'Assistant answers with a published figure',
    /HTTP 500/,
  ],
  [
    'a wrong method that is not found',
    'GET /api/ask',
    json({}, { status: 404 }),
    'Wrong method is refused',
    /GET \/api\/ask gives HTTP 404 and not 405/,
  ],
  [
    '405 without the right method',
    'POST /data/public.json',
    json({}, { status: 405 }),
    'Wrong method is refused',
    /Allow header does not name GET/,
  ],
  [
    'the home page for every address',
    'GET /no-such-page-for-a-check',
    html(page),
    'Unknown address is not found',
    /HTTP 200 and not 404/,
  ],
  [
    'the page of the platform for an unknown address',
    'GET /no-such-page-for-a-check',
    html('Not found', { status: 404 }),
    'Unknown address is not found',
    /does not name the site/,
  ],
  [
    'JSON for a person',
    'GET /no-such-page-for-a-check',
    json({}, { status: 404 }),
    'Unknown address is not found',
    /"application\/json" and not "text\/html"/,
  ],
  [
    'a page for a program',
    'GET /api/no-such-address-for-a-check',
    html('Not found', { status: 404 }),
    'Unknown address is not found',
    /API address has the type "text\/html"/,
  ],
  [
    'a site that is not well',
    'GET /healthz',
    json({ status: 'down', version: 'abc123' }),
    'Health and version',
    /has the status "down"/,
  ],
  [
    'a health answer without a version',
    'GET /healthz',
    json({ status: 'ok' }),
    'Health and version',
    /names no version/,
  ],
  [
    'no health address',
    'GET /healthz',
    json({}, { status: 404 }),
    'Health and version',
    /HTTP 404/,
  ],
  [
    'another version',
    'GET /healthz',
    json({ status: 'ok', version: 'old' }),
    'Health and version',
    /The version is old and not abc123/,
  ],
  [
    'a health answer that is no JSON',
    'GET /healthz',
    reply('application/json', 'ok'),
    'Health and version',
    /does not hold a JSON object/,
  ],
  [
    'a reviewer record for anyone',
    'GET /api/restricted-check',
    json({ value: 'x' }),
    'Reviewer access stays closed',
    /HTTP 200 and not 403/,
  ],
];
for (const [fault, path, bad, name, detail] of faults)
  test(`${fault} is noticed`, async (t) => {
    const address = await serve(t, (request) =>
      `${request.method} ${request.url}` === path ? bad : goodSite(request),
    );
    const report = await run(address, { expectVersion: 'abc123' });
    const [first, ...others] = failures(report);
    assert.equal(first?.name, name);
    assert.match(first?.detail ?? '', detail);
    assert.deepEqual(others, []);
    assert.equal(exitCode(report), 1);
  });

test('every answer needs the security headers', async (t) => {
  for (const path of Object.keys(pages)) {
    const address = await serve(t, (request) =>
      `${request.method} ${request.url}` === path ? withoutCsp(path) : goodSite(request),
    );
    const [first, ...others] = failures(await run(address));
    assert.equal(first?.name, 'Security headers', path);
    assert.equal(
      first?.detail,
      `Content-Security-Policy is missing on ${path.replace(/^GET (?!.*ask)/, '')}.`,
    );
    assert.deepEqual(others, []);
  }
});

test('an answer from a cache on the way is noticed on the second visit', async (t) => {
  let visits = 0;
  const address = await serve(t, (request) =>
    request.url === '/api/permissions' && ++visits === 2
      ? json({ role: 'public-data viewer' }, { 'cf-cache-status': 'HIT' })
      : goodSite(request),
  );
  const [first, ...others] = failures(await run(address));
  assert.match(first?.detail ?? '', /\/api\/permissions came from a cache/);
  assert.deepEqual(others, []);
});

test('a site that believes a made-up identity fails', async (t) => {
  const address = await serve(t, (request) =>
    request.url === '/api/permissions' && request.headers['oai-authenticated-user-id']
      ? json({ role: 'reviewer' })
      : goodSite(request),
  );
  const [first, ...others] = failures(await run(address));
  assert.match(first?.detail ?? '', /made-up id gets the role "reviewer"/);
  assert.deepEqual(others, []);
});

test('unreadable data fails the two checks that need it', async (t) => {
  for (const [body, detail] of [
    ['{"metrics":', /does not hold a JSON object/],
    ['{"metrics":{}}', /holds no series/],
    ['{"metrics":{"combined":{"name":"Oil","unit":"kb/d","rows":[null]}}}', /unexpected form/],
  ] as const) {
    const address = await serve(t, (request) =>
      request.url === '/data/public.json' && request.method === 'GET'
        ? reply('application/json', body)
        : goodSite(request),
    );
    const found = failures(await run(address));
    assert.deepEqual(
      found.map((check) => check.name),
      ['Published data', 'Assistant answers with a published figure'],
    );
    for (const check of found) assert.match(check.detail, detail);
  }
});

test('uncompressed text is for a person to judge and is no failure', async (t) => {
  const address = await serve(t, (request) =>
    request.url === '/assets/app-2.js'
      ? reply('text/javascript', 'run()', forever)
      : goodSite(request),
  );
  const report = await run(address);
  const open = report.checks.filter((check) => check.verdict === 'check by hand');
  assert.deepEqual(
    open.map((check) => check.name),
    ['Text is compressed'],
  );
  assert.equal(exitCode(report), 0);
});

test('a site that asks for sign-in is reported as that, in every form', async (t) => {
  const gates: Reply[] = [
    html('Unauthorized', { status: 401 }),
    ...[
      'https://auth.platform.example/authorize',
      'https://platform.example/authorize?client=1',
      'https://platform.example/sites/access?next=x',
      'https://platform.example/realms/x/protocol/openid-connect/start',
      'https://platform.example/start?next=x',
      '/signin-with-account?next=/',
      '/users/sign_in',
    ].map((location) => reply('text/plain', '', { status: 302, location })),
    html('<title>Welcome</title><button>Sign in to continue</button>'),
    html('<title>Welcome</title><button>Continue with an account</button>'),
    html('<title>Sign in to Petroleum Intelligence Nigeria</title><button>Sign in</button>'),
    html('<title>Petroleum Intelligence Nigeria</title><button>Log in</button>'),
    html('<title>Sign in</title><script type="module" src="/assets/form.js"></script>'),
  ];
  for (const gate of gates) {
    const seen: IncomingMessage[] = [];
    const report = await run(await serve(t, () => gate, seen));
    assert.equal(report.closed, 'sign-in', gate.headers['location'] ?? gate.body);
    assert.ok(report.checks.length > 5);
    for (const { verdict, detail } of report.checks) {
      assert.equal(verdict, 'check by hand');
      assert.match(detail, /sign/);
    }
    assert.equal(seen.length, 1);
    assert.equal(exitCode(report), 3);
  }
});

test('a refusal is not taken for sign-in, and a check for browsers is named', async (t) => {
  const refused = await run(await serve(t, () => json({ error: 'No' }, { status: 403 })));
  assert.equal(refused.closed, 'refused');
  assert.match(refused.checks[0]?.detail ?? '', /asks for sign-in, or it blocks automated tools/);
  for (const status of [403, 503]) {
    const challenge = html('Just a moment...', { status, 'cf-mitigated': 'challenge' });
    const report = await run(await serve(t, () => challenge));
    assert.equal(report.closed, 'browsers only');
    assert.match(report.checks[0]?.detail ?? '', /only a browser can pass/);
    assert.equal(exitCode(report), 3);
  }
});

test('another page at the address gives one clear line and no further request', async (t) => {
  const others: [Reply, RegExp][] = [
    [
      reply('text/plain', '', { status: 301, location: 'https://www.site.example/?' }),
      /HTTP 301 and leads to https:\/\/www\.site\.example\/\. If the site has moved/,
    ],
    [reply('text/plain', '', { status: 302 }), /HTTP 302 without a usable address/],
    [html('<title>Parked</title>Buy this address'), /not a page of the site/],
    [html('Slow down', { status: 429 }), /fewer requests/],
    [html('Unavailable', { status: 503 }), /HTTP 503 and not 200/],
  ];
  for (const [other, detail] of others) {
    const seen: IncomingMessage[] = [];
    const report = await run(await serve(t, () => other, seen));
    assert.equal(report.closed, undefined);
    assert.equal(report.checks.length, 1);
    assert.match(failures(report)[0]?.detail ?? '', detail);
    assert.match(failures(report)[0]?.detail ?? '', /The other checks did not run\.$/);
    assert.equal(seen.length, 1);
    assert.equal(exitCode(report), 1);
  }
});

test('an access token opens the site and stays out of the report', async (t) => {
  const seen: IncomingMessage[] = [];
  const address = await serve(
    t,
    (request) =>
      request.headers['oai-sites-authorization'] === 'Bearer made-up-token'
        ? goodSite(request)
        : html('', { status: 401 }),
    seen,
  );
  const report = await run(address, { accessToken: 'made-up-token' });
  assert.equal(exitCode(report), 0);
  assert.doesNotMatch(JSON.stringify(report), /made-up-token/);
  const refused = await run(address, { accessToken: 'another' });
  assert.equal(refused.closed, 'sign-in');
});

test('a token does not go to another site that the page names', async (t) => {
  const seen: IncomingMessage[] = [];
  const { host } = await serve(t, goodSite, seen);
  const address = await serve(t, (request) =>
    request.url === '/'
      ? html(page.replace('/assets/app-2.js', `/\\${host}/a.js`))
      : goodSite(request),
  );
  const [first] = failures(await run(address, { accessToken: 'made-up-token' }));
  assert.equal(first?.detail, `/\\${host}/a.js leads to another site.`);
  assert.equal(seen.length, 0);
});

test('a token that the site repeats is hidden', async (t) => {
  const accessToken = 'made/up+token=';
  const echo = `Bearer ${accessToken} ${encodeURIComponent(accessToken)}`;
  const address = await serve(t, (request) =>
    request.url === '/healthz' ? json({ status: echo, version: 'x' }) : goodSite(request),
  );
  const [first] = failures(await run(address, { accessToken }));
  assert.equal(first?.detail, '/healthz has the status "Bearer *** ***".');
});

test('a site that does not answer gives one clear line', async () => {
  const report = await run(new URL(`http://127.0.0.1:${await closedPort()}`));
  assert.deepEqual(
    report.checks.map((check) => check.detail),
    ['No answer: it refused the connection. The other checks did not run.'],
  );
  assert.equal(exitCode(report), 1);
});

test('a request without an answer is told from an answer in a wrong form', async (t) => {
  const port = await listenHttp(t, (request, response) => {
    if (request.url === '/healthz') return void request.socket.destroy();
    const { status, headers, body } = goodSite(request);
    response.writeHead(status, headers).end(body);
  });
  const [first, ...others] = failures(await run(new URL(`http://127.0.0.1:${port}`)));
  assert.equal(first?.detail, 'No answer: it closed the connection.');
  assert.deepEqual(others, []);
});

test('each check takes one line that starts with its verdict', () => {
  assert.equal(
    formatCheck({ name: 'Page loads', verdict: 'pass', detail: 'HTTP 200.' }),
    'pass           Page loads: HTTP 200.',
  );
});

// ---------- The command ----------

const command = async (args: string[], settings: Record<string, string> = {}) => {
  const env: NodeJS.ProcessEnv = { ...process.env, SITE_ACCESS_TOKEN: '', ...settings };
  const script = [`${root}scripts/smoke.ts`, ...args];
  try {
    return { code: 0, ...(await promisify(execFile)(process.execPath, script, { env })) };
  } catch (error) {
    return error as { code: number; stdout: string; stderr: string };
  }
};

test('the command explains sign-in, lists what only a person can check, and ends with 3', async (t) => {
  const address = await serve(t, () => html('Unauthorized', { status: 401 }));
  const { code, stdout } = await command([address.href]);
  assert.equal(code, 3);
  assert.match(stdout, /asks visitors to sign in, so nothing behind the sign-in was checked/);
  assert.match(stdout, /SITE_ACCESS_TOKEN/);
  for (const { title } of handChecks) assert.ok(stdout.includes(title), title);
});

test('the command ends with 1 after a failure and 2 without a usable address', async (t) => {
  // The made-up data has other months than data/.
  const { href } = await serve(t, goodSite);
  const { code, stdout } = await command([href, '--expect-version', 'other']);
  assert.equal(code, 1);
  assert.match(stdout, /^fail +Published data: /m);
  assert.match(stdout, /^fail +Health and version: The version is abc123 and not other\./m);
  for (const args of [[], ['site'], ['http://site.example'], ['https://a.example', '--fast']]) {
    const result = await command(args);
    assert.equal(result.code, 2, args.join(' '));
    assert.match(result.stderr, /Usage: npm run smoke/);
  }
});

test('the command sends a token, and never prints it', async (t) => {
  const seen: IncomingMessage[] = [];
  const gated: Site = (request) =>
    request.headers['oai-sites-authorization'] === 'Bearer made-up-token'
      ? goodSite(request)
      : html('', { status: 401 });
  const { href } = await serve(t, gated, seen);
  // A line break at the end is a common slip and does no harm.
  const opened = await command([href], { SITE_ACCESS_TOKEN: 'made-up-token\n' });
  assert.match(opened.stdout, /^pass +Page loads: /m);
  assert.doesNotMatch(opened.stdout, /made-up-token/);
  const refused = await command([href], { SITE_ACCESS_TOKEN: 'another-token' });
  assert.equal(refused.code, 3);
  assert.match(refused.stdout, /did not accept the token/);
  assert.doesNotMatch(refused.stdout, /another-token/);

  const before = seen.length;
  for (const token of ['made-up\ntoken', 'made-up token', '"made-up"', 'made-up\u2026']) {
    const { code, stdout, stderr } = await command([href], { SITE_ACCESS_TOKEN: token });
    assert.equal(code, 2);
    assert.match(stderr, /^SITE_ACCESS_TOKEN holds .* Copy the token again\.$/m);
    assert.doesNotMatch(stdout + stderr, /made-up/);
  }
  assert.equal(seen.length, before);
});

test('the command does not run with certificate checking turned off', async (t) => {
  const seen: IncomingMessage[] = [];
  const { href } = await serve(t, goodSite, seen);
  const { code, stderr } = await command([href], { NODE_TLS_REJECT_UNAUTHORIZED: '0' });
  assert.equal(code, 2);
  assert.match(stderr, /turns certificate checking off/);
  assert.equal(seen.length, 0);
});
