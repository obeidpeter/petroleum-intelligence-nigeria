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
import type { AskResponse } from '../../../src/assistant/contract.ts';
import type { Answer } from '../../../src/shared/types.ts';
import { makeDataset } from '../../fixtures/data.ts';
import { listenHttp } from '../../fixtures/http.ts';

const dataset = makeDataset();
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'",
  'X-Content-Type-Options': 'nosniff',
};
const expectedMonths = Object.fromEntries(
  Object.entries(dataset.metrics).map(([id, { rows }]) => [id, rows.map((row) => row.period)]),
);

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

const page = `<!doctype html><title>Petroleum Intelligence Nigeria</title>
  <link rel="canonical" href="/elsewhere"><link rel="stylesheet" href="/assets/app-1.css" />
  <script type="module" src="/assets/app-2.js"></script>`;
const answer: Answer = {
  title: 'Oil and condensate',
  lines: [{ type: 'Reported fact', text: 'February 2025 recorded 1,100.00 kb/d.' }],
  sources: [],
  metric: 'combined',
  periods: ['2025-02'],
};

/** What a site that works answers. */
const pages: Record<string, Reply> = {
  'GET /': html(page),
  'GET /assets/app-1.css': reply('text/css', 'p{}', forever),
  'GET /assets/app-2.js': reply('text/javascript; charset=utf-8', 'run()', {
    ...forever,
    'content-encoding': 'identity',
  }),
  'GET /data/public.json': json(dataset),
  'POST /data/public.json': json({}, { status: 405, allow: 'GET, HEAD' }),
  'GET /api/permissions': json({ role: 'public-data viewer' }),
  'GET /api/restricted-check': json({ error: 'No' }, { status: 403 }),
  'POST /api/ask': json(answer),
  'GET /api/ask': json({}, { status: 405, allow: 'POST' }),
  'GET /healthz': json({ status: 'ok', version: 'abc123' }),
  'GET /no-such-page-for-a-check': html('Not found', { status: 404 }),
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
  smoke({ address, expectedMonths, securityHeaders, pauseMs: 0, ...options });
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

test('the answer of the new assistant is understood too', async (t) => {
  const response = (value: number, period = '2025-02'): Partial<AskResponse> => ({
    kind: 'answer',
    title: 'Oil and condensate',
    query: {
      intent: 'series',
      operation: 'point',
      measures: ['combined'],
      periods: [period],
      entities: [],
    },
    blocks: [{ type: 'stat', label: 'February 2025', value, unit: 'kb/d', period }],
  });
  for (const [body, problems] of [
    [response(1100), 0],
    [response(1000), 1],
    [response(1100, '2025-01'), 1],
    [{ ...response(1100), kind: 'clarify' }, 1],
  ] as const) {
    const address = await serve(t, (request) =>
      request.method === 'POST' && request.url === '/api/ask' ? json(body) : goodSite(request),
    );
    assert.equal(failures(await run(address)).length, problems, JSON.stringify(body));
  }
});

const shorter = makeDataset();
shorter.metrics['combined']?.rows.pop();
const withoutCsp = json(dataset);
delete withoutCsp.headers['Content-Security-Policy'];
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
    /another title/,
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
    withoutCsp,
    'Security headers',
    /\/data\/public\.json arrives without Content-Security-Policy/,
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
    /"combined" differs.*2025-03 missing, nothing extra/,
  ],
  [
    'another figure in the answer',
    'POST /api/ask',
    json({ ...answer, lines: [{ type: '', text: 'February 2025 recorded 1,000.00 kb/d.' }] }),
    'Assistant answers with a published figure',
    /should give 1,100\.00 kb\/d.*without that figure/,
  ],
  [
    'an answer about another month',
    'POST /api/ask',
    json({ ...answer, periods: ['2025-01'] }),
    'Assistant answers with a published figure',
    /about 2025-01/,
  ],
  [
    'an answer about another series',
    'POST /api/ask',
    json({ ...answer, metric: 'crude' }),
    'Assistant answers with a published figure',
    /another series/,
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
    'JSON for a person',
    'GET /no-such-page-for-a-check',
    json({}, { status: 404 }),
    'Unknown address is not found',
    /"application\/json" and not "text\/html"/,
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
  const address = await serve(t, (request) =>
    request.url === '/data/public.json' && request.method === 'GET'
      ? reply('application/json', '{"metrics":')
      : goodSite(request),
  );
  assert.deepEqual(
    failures(await run(address)).map((check) => check.name),
    ['Published data', 'Assistant answers with a published figure'],
  );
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
    json({ error: 'Forbidden' }, { status: 403 }),
    reply('text/plain', '', { status: 302, location: 'https://auth.platform.example/authorize' }),
    reply('text/plain', '', { status: 307, location: '/signin-with-account?next=/' }),
    html('<title>Welcome</title><button>Sign in to continue</button>'),
  ];
  for (const gate of gates) {
    const seen: IncomingMessage[] = [];
    const report = await run(await serve(t, () => gate, seen));
    assert.equal(report.signIn, true, gate.body);
    assert.ok(report.checks.length > 5);
    for (const { verdict, detail } of report.checks) {
      assert.equal(verdict, 'check by hand');
      assert.match(detail, /sign/);
    }
    assert.equal(seen.length, 1);
    assert.equal(exitCode(report), 3);
  }
});

test('a redirect to another address of the site is a failure and not a sign-in page', async (t) => {
  const moved = reply('text/plain', '', { status: 301, location: 'https://www.site.example/' });
  const report = await run(await serve(t, () => moved));
  assert.equal(report.signIn, false);
  assert.match(failures(report)[0]?.detail ?? '', /HTTP 301/);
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
  assert.equal(refused.signIn, true);
});

test('a site that does not answer gives one clear line', async () => {
  const { checks } = await run(new URL('http://127.0.0.1:1'));
  assert.equal(checks.length, 1);
  assert.match(checks[0]?.detail ?? '', /No answer from the site: .*The other checks did not run/);
});

test('each check takes one line that starts with its verdict', () => {
  assert.equal(
    formatCheck({ name: 'Page loads', verdict: 'pass', detail: 'HTTP 200.' }),
    'pass           Page loads: HTTP 200.',
  );
});

// ---------- The command ----------

const command = async (...args: string[]) => {
  const env = { ...process.env };
  delete env['SITE_ACCESS_TOKEN'];
  const script = [`${root}scripts/smoke.ts`, ...args];
  try {
    return { code: 0, ...(await promisify(execFile)(process.execPath, script, { env })) };
  } catch (error) {
    return error as { code: number; stdout: string; stderr: string };
  }
};

test('the command explains sign-in, lists what only a person can check, and ends with 3', async (t) => {
  const address = await serve(t, () => html('Unauthorized', { status: 401 }));
  const { code, stdout } = await command(address.href);
  assert.equal(code, 3);
  assert.match(stdout, /asks visitors to sign in, so nothing behind the sign-in was checked/);
  assert.match(stdout, /SITE_ACCESS_TOKEN/);
  for (const { title } of handChecks) assert.ok(stdout.includes(title), title);
});

test('the command ends with 1 after a failure and 2 without a usable address', async (t) => {
  // The made-up data has other months than data/.
  const { code, stdout } = await command((await serve(t, goodSite)).href);
  assert.equal(code, 1);
  assert.match(stdout, /^fail +Published data: /m);
  for (const args of [[], ['site'], ['http://site.example'], ['https://a.example', '--fast']]) {
    const result = await command(...args);
    assert.equal(result.code, 2, args.join(' '));
    assert.match(result.stderr, /Usage: npm run smoke/);
  }
});
