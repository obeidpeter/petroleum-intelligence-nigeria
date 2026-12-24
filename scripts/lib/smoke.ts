// Checks a published copy of the site from outside, with the requests that any visitor could make.
import { setTimeout as sleep } from 'node:timers/promises';
import { formatNumber } from '../../src/shared/format.ts';
import { isPublished } from '../../src/shared/observation.ts';
import { formatPeriod, isPeriod } from '../../src/shared/periods.ts';
import type { Dataset } from '../../src/shared/types.ts';
import { describeFailure, userAgent } from './http.ts';
import { gradeAnswer } from './smoke-answer.ts';
import { assetPaths, firstLook, namesSite, type Closed, type Reply } from './smoke-gate.ts';

export type Verdict = 'pass' | 'fail' | 'check by hand';

export interface Check {
  name: string;
  verdict: Verdict;
  detail: string;
}

export interface SmokeOptions {
  /** Only the origin counts. */
  address: URL;
  /** The series that the site should publish, by id. */
  expected: Dataset['metrics'];
  /** An address for each kind of page. */
  pages: readonly string[];
  /** The headers that every response should carry. */
  securityHeaders: Record<string, string>;
  /** The version that /healthz should name. */
  expectVersion?: string | undefined;
  /** Lets requests past the sign-in of the hosting platform. */
  accessToken?: string | undefined;
  timeoutMs?: number;
  /** The pause after each check. The site is a live one with other visitors. */
  pauseMs?: number;
}

export interface SmokeReport {
  checks: Check[];
  /** Set when the site let the script see nothing, so nothing could be checked. */
  closed?: Closed;
}

/** The header in which the platform names a signed-in visitor. The id belongs to nobody. */
const madeUpIdentity = { 'oai-authenticated-user-id': 'made-up-id-for-a-check' };
const asJson = { 'content-type': 'application/json' };
const wantsPage = { accept: 'text/html,application/xhtml+xml' };
const oneDay = 86_400;

/** Ends a check with "fail" and the reason. */
class Failed extends Error {}
/** A request got no answer at all. */
class NoAnswer extends Error {}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Failed(message);
}

export async function smoke(options: SmokeOptions): Promise<SmokeReport> {
  const { address, accessToken } = options;
  const replies: Site['replies'] = [];

  const send = async (path: string, init: RequestInit = {}): Promise<Reply> => {
    const url = new URL(path, address.origin);
    // A path from the page can name another host, for example as "/\host/". The token stays here.
    expect(url.origin === address.origin, `${path} leads to another site.`);
    try {
      const response = await fetch(url, {
        ...init,
        // Never followed, so that the token cannot reach another site.
        redirect: 'manual',
        headers: {
          'user-agent': userAgent,
          ...(accessToken ? { 'OAI-Sites-Authorization': `Bearer ${accessToken}` } : {}),
          ...(init.headers as Record<string, string>),
        },
        signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
      });
      const { status, headers } = response;
      const type = headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
      const reply = { status, type, headers, body: await response.text() };
      replies.push({ what: init.method ? `${init.method} ${path}` : path, headers });
      return reply;
    } catch (error) {
      throw new NoAnswer(`No answer: ${describeFailure(error)}.`);
    }
  };

  // The site may repeat the token in an answer, and the report may end up in a log.
  const secrets = accessToken ? [accessToken, encodeURIComponent(accessToken)] : [];
  const report = (name: string, verdict: Verdict, detail: string): Check => ({
    name,
    verdict,
    detail: secrets.reduce((text, secret) => text.replaceAll(secret, '***'), detail),
  });

  const stop = (detail: string): SmokeReport => ({
    checks: [report('Page loads', 'fail', `${detail} The other checks did not run.`)],
  });
  let page: Reply;
  try {
    page = await send('/', { headers: wantsPage });
  } catch (error) {
    return stop(explain(error));
  }
  const look = firstLook(page, address);
  if (look.kind === 'another page') return stop(look.detail);
  const steps = makeSteps({ page, send, replies }, options);
  if (look.kind !== 'site')
    return {
      closed: look.kind,
      checks: steps.map(({ name }) => report(name, 'check by hand', look.detail)),
    };

  const checks: Check[] = [];
  for (const { name, run } of steps) {
    try {
      const result = await run();
      checks.push(
        typeof result === 'string'
          ? report(name, 'pass', result)
          : report(name, result.verdict, result.detail),
      );
    } catch (error) {
      checks.push(report(name, 'fail', explain(error)));
    }
    await sleep(options.pauseMs ?? 100);
  }
  return { checks };
}

const explain = (error: unknown): string =>
  error instanceof Failed || error instanceof NoAnswer
    ? error.message
    : `An answer has an unexpected form (${error instanceof Error ? error.message : 'unknown'}).`;

interface Site {
  /** The answer for "/", already loaded. */
  page: Reply;
  send: (path: string, init?: RequestInit) => Promise<Reply>;
  /** The headers of every answer so far. */
  replies: { what: string; headers: Headers }[];
}

interface Step {
  name: string;
  /** Returns the detail of a pass, or a verdict of its own. */
  run: () => Promise<string | Omit<Check, 'name'>>;
}

function makeSteps(
  { page, send, replies }: Site,
  { address, expected, pages, securityHeaders, expectVersion, pauseMs = 100 }: SmokeOptions,
): Step[] {
  const assets = assetPaths(page.body);
  // Loaded once for all the checks that need them.
  const loaded = new Map<string, Promise<Reply>>();
  const load = (path: string) => {
    const reply = loaded.get(path) ?? send(path);
    loaded.set(path, reply);
    return reply;
  };
  const loadAsset = async (path: string) => {
    const reply = await load(path);
    expectReply(reply, path, 200, assetTypes[path.split('.').at(-1) ?? '']);
    expect(reply.body, `${path} is empty.`);
  };
  const published = async () => readDataset(await load('/data/public.json'));

  return [
    {
      name: 'Page loads',
      async run() {
        expectReply(page, '/', 200, 'text/html');
        expect(namesSite(page), 'The page does not name the site.');
        return `HTTP 200, ${page.type}.`;
      },
    },
    {
      name: 'Pages have their own addresses',
      async run() {
        const about = await send('/about', { headers: wantsPage });
        expectReply(about, '/about', 200, 'text/html');
        expect(namesSite(about) && /<h1\b/.test(about.body), '/about is not a page of the site.');
        expect(titleOf(about) !== titleOf(page), '/about gives the same page as /.');
        // One address has one spelling. The answer must not name another site.
        const { status, headers } = await send('/About/', { headers: wantsPage });
        const target = headers.get('location') ?? '';
        expect(
          status === 308 && new URL(target, address).href === new URL('/about', address).href,
          `/About/ gives HTTP ${status} and "Location: ${target}". It should lead to /about.`,
        );
        expectReply(await send('/feed.xml'), '/feed.xml', 200, 'application/atom+xml');
        return '/about loads, another spelling of it leads there, and /feed.xml loads.';
      },
    },
    {
      name: 'Assets load',
      async run() {
        for (const kind of ['.js', '.css'])
          expect(
            assets.some((path) => path.endsWith(kind)),
            `The page names no ${kind} file of its own.`,
          );
        for (const path of assets) await loadAsset(path);
        return `${assets.join(', ')}.`;
      },
    },
    {
      name: 'Every kind of page opens',
      async run() {
        const titles = new Map([[titleOf(page), '/']]);
        const files = new Set<string>();
        // The checks above have opened these two.
        const others = pages.filter((path) => path !== '/' && path !== '/about');
        for (const path of others) {
          const reply = await send(path, { headers: wantsPage });
          expectReply(reply, path, 200, 'text/html');
          expect(
            namesSite(reply) && /<h1\b/.test(reply.body),
            `${path} is not a page of the site.`,
          );
          const same = titles.get(titleOf(reply));
          expect(same === undefined, `${path} gives the same page as ${same}.`);
          titles.set(titleOf(reply), path);
          for (const file of assetPaths(reply.body)) if (!assets.includes(file)) files.add(file);
          await sleep(pauseMs);
        }
        // Most kinds of page have a stylesheet of their own.
        for (const file of files) await loadAsset(file);
        return `${others.length} pages and ${files.size} more files of theirs load.`;
      },
    },
    {
      name: 'Assets are cacheable',
      async run() {
        const hashed = assets.filter((path) => path.startsWith('/assets/'));
        expect(hashed.length, 'The page names no file in /assets/.');
        for (const path of hashed) {
          const value = (await load(path)).headers.get('cache-control') ?? '';
          const age = Number(/\bmax-age=(\d+)/.exec(value)?.[1] ?? 0);
          expect(
            age >= oneDay && !/no-store|no-cache/.test(value),
            `${path} has "Cache-Control: ${value}". Its name changes with its content, so browsers may keep it.`,
          );
        }
        return 'Browsers may keep the files in /assets/ for a day or longer.';
      },
    },
    {
      name: 'Pages and answers are not stored',
      async run() {
        // Asked twice, because a cache on the way shows itself from the second time.
        for (const path of ['/', '/api/permissions', '/', '/api/permissions']) {
          const { headers } = await send(path);
          const value = headers.get('cache-control') ?? '';
          const needed = path === '/' ? /no-store|no-cache|max-age=0/ : /no-store/;
          expect(needed.test(value), `${path} has "Cache-Control: ${value}".`);
          const hit = /HIT/i.test(headers.get('cf-cache-status') ?? '');
          expect(!hit && !headers.get('age'), `${path} came from a cache on the way.`);
        }
        return 'Every visit gets a fresh page and fresh answers.';
      },
    },
    {
      name: 'Text is compressed',
      async run() {
        const path = assets.find((item) => item.endsWith('.js')) ?? '/';
        const reply = await load(path);
        const encoding = reply.headers.get('content-encoding');
        if (encoding) return `${path} arrives as ${encoding}.`;
        const size = Math.round(Buffer.byteLength(reply.body) / 1024);
        return {
          verdict: 'check by hand',
          detail: `${path} arrives uncompressed (${size} KB). That is normal for a local server.`,
        };
      },
    },
    {
      name: 'Published data',
      async run() {
        const { metrics } = await published();
        for (const [id, series] of Object.entries(expected)) {
          const problem = compareSeries(metrics[id], series);
          expect(!problem, `The series "${id}" differs from data/ in this project: ${problem}.`);
        }
        const others = Object.keys(metrics).filter((id) => !Object.hasOwn(expected, id));
        expect(!others.length, `data/ in this project has no series "${others.join('", "')}".`);
        const months = Object.values(expected).flatMap(({ rows }) => rows.map((row) => row.period));
        months.sort();
        const { length } = Object.keys(expected);
        return `${length} series, ${months[0]} to ${months.at(-1)}, with the figures in data/.`;
      },
    },
    {
      name: 'Files to download',
      async run() {
        const index = '/data/v1/index.json';
        const reply = await send(index);
        expectReply(reply, index, 200, 'application/json');
        const { series, derived, tables } = parseJson(reply, index) as FileIndex;
        for (const [id, { rows }] of Object.entries(expected)) {
          const files = series.find((item) => item.id === id)?.files;
          expect(files, `${index} does not name the files of "${id}".`);
          const month = rows.findLast(isPublished)?.period ?? '';
          for (const [path, type] of [
            [files.csv, 'text/csv'],
            [files.json, 'application/json'],
          ] as const) {
            const file = await send(path);
            expectReply(file, path, 200, type);
            expect(file.body.includes(month), `${path} has no figure for ${month}.`);
          }
          await sleep(pauseMs);
        }
        // One table and one measure that the site works out stand for the others.
        for (const { files } of [...derived.slice(0, 1), ...tables.slice(0, 1)])
          expectReply(await send(files.csv), files.csv, 200, 'text/csv');
        return `${Object.keys(expected).length} series load as CSV and JSON, up to their newest month, and so does a table.`;
      },
    },
    {
      name: 'The search finds a series',
      async run() {
        const [name = ''] = Object.values(expected).map((series) => series.name);
        const path = `/api/find?q=${encodeURIComponent(name)}`;
        const reply = await send(path);
        expectReply(reply, path, 200, 'application/json');
        const { results } = parseJson(reply, path) as { results: { name: string }[] };
        expect(
          results.some((result) => result.name === name),
          `${path} does not find "${name}".`,
        );
        return `"${name}" is among the ${results.length} results for these words.`;
      },
    },
    {
      name: 'Assistant answers with a published figure',
      async run() {
        const { metrics, sources } = await published();
        for (const [series, { name, unit, rows, ...metric }] of Object.entries(metrics)) {
          const row = rows.findLast(isPublished);
          if (!row) continue;
          const { period, value } = row;
          const source = sources[row.source ?? metric.source]?.url;
          expect(source, `/data/public.json does not name the source of "${series}".`);
          const month = formatPeriod(period);
          const question = `What was ${name} in ${month}?`;
          const reply = await send('/api/ask', {
            method: 'POST',
            headers: asJson,
            body: JSON.stringify({ question }),
          });
          expectReply(reply, '/api/ask', 200, 'application/json');
          const figure = `${formatNumber(value)} ${unit}`;
          const answer = parseJson(reply, '/api/ask');
          const problem = gradeAnswer(answer, { series, period, value, unit, source });
          expect(!problem, `"${question}" should give ${figure}. ${problem}`);
          return `"${question}" gives ${figure} and the source, as published.`;
        }
        throw new Failed('The published data has no figure to ask about.');
      },
    },
    {
      name: 'Wrong method is refused',
      async run() {
        for (const [method, path, allowed] of [
          ['GET', '/api/ask', 'POST'],
          ['POST', '/data/public.json', 'GET'],
        ] as const) {
          const { status, headers } = await send(path, { method });
          expect(status === 405, `${method} ${path} gives HTTP ${status} and not 405.`);
          const allow = headers.get('allow') ?? '';
          expect(
            allow.split(/\s*,\s*/).includes(allowed),
            `${method} ${path} gives 405, but its Allow header does not name ${allowed}.`,
          );
        }
        return 'HTTP 405, and the Allow header names the right method.';
      },
    },
    {
      name: 'Unknown address is not found',
      async run() {
        const forPeople = await send('/no-such-page-for-a-check', { headers: wantsPage });
        expectReply(forPeople, 'An unknown page', 404, 'text/html');
        expect(namesSite(forPeople), 'The page for an unknown address does not name the site.');
        const forPrograms = await send('/api/no-such-address-for-a-check');
        expectReply(forPrograms, 'An unknown API address', 404, 'application/json');
        return 'HTTP 404, as a page for people and as JSON for programs.';
      },
    },
    {
      name: 'Health and version',
      async run() {
        const reply = await send('/healthz');
        expectReply(reply, '/healthz', 200, 'application/json');
        const { status, version } = parseJson(reply, '/healthz') as Record<string, unknown>;
        expect(status === 'ok', `/healthz has the status ${JSON.stringify(status)}.`);
        expect(typeof version === 'string' && version, '/healthz names no version.');
        expect(
          expectVersion === undefined || version === expectVersion,
          `The version is ${version} and not ${expectVersion}.`,
        );
        return `The version is ${version}${expectVersion ? ', as expected' : ''}.`;
      },
    },
    {
      name: 'Reviewer access stays closed',
      async run() {
        const role = await send('/api/permissions', { headers: madeUpIdentity });
        expectReply(role, '/api/permissions', 200, 'application/json');
        const { role: name } = parseJson(role, '/api/permissions') as Record<string, unknown>;
        expect(
          name === 'public-data viewer',
          `A visitor with a made-up id gets the role ${JSON.stringify(name)}.`,
        );
        const record = await send('/api/restricted-check', { headers: madeUpIdentity });
        expect(
          record.status === 403,
          `A visitor with a made-up id gets HTTP ${record.status} and not 403 for the reviewer record.`,
        );
        return 'A made-up id gets the public role and no reviewer record.';
      },
    },
    {
      // The last check, because it looks at every answer that the others received.
      name: 'Security headers',
      async run() {
        const plain = (value: string) => value.replace(/\s+/g, ' ').trim();
        const problems = new Map<string, Set<string>>();
        for (const { what, headers } of replies)
          for (const [name, value] of Object.entries(securityHeaders)) {
            const received = headers.get(name);
            if (received !== null && plain(received) === plain(value)) continue;
            const problem =
              received === null
                ? `${name} is missing`
                : `${name} is "${received}" and not "${value}"`;
            problems.set(problem, (problems.get(problem) ?? new Set()).add(what));
          }
        const texts = [...problems].map(([problem, on]) => `${problem} on ${[...on].join(', ')}.`);
        expect(!texts.length, texts.join(' '));
        return `${Object.keys(securityHeaders).join(', ')} arrive unchanged with every answer.`;
      },
    },
  ];
}

/** The part of /data/v1/index.json that is checked. */
type FileIndex = Record<
  'series' | 'derived' | 'tables',
  { id: string; files: { csv: string; json: string } }[]
>;

const titleOf = ({ body }: Reply): string => /<title>([^<]*)/.exec(body)?.[1] ?? '';

/** Returns the first difference between a published series and the one in data/. */
function compareSeries(
  published: Dataset['metrics'][string] | undefined,
  expected: Dataset['metrics'][string],
): string | undefined {
  if (!published) return 'it is missing';
  if (published.unit !== expected.unit)
    return `its unit is ${published.unit} and not ${expected.unit}`;
  const months = published.rows.map((row) => row.period);
  const expectedMonths = expected.rows.map((row) => row.period);
  const lists = {
    missing: expectedMonths.filter((month) => !months.includes(month)),
    extra: months.filter((month) => !expectedMonths.includes(month)),
    'listed twice': months.filter((month, index) => months.indexOf(month) !== index),
  };
  for (const [problem, list] of Object.entries(lists))
    if (list.length) return `${list.join(', ')} ${problem}`;
  for (const { period, value } of expected.rows) {
    const found = published.rows.find((row) => row.period === period)?.value;
    if (found !== value)
      return `${period} has ${found ?? 'no figure'} and not ${value ?? 'no figure'}`;
  }
  return undefined;
}

const assetTypes: Record<string, string> = {
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
};

function expectReply(reply: Reply, what: string, status: number, type: string | undefined): void {
  expect(reply.status === status, `${what} gives HTTP ${reply.status} and not ${status}.`);
  expect(
    type === undefined || reply.type === type,
    `${what} has the type "${reply.type}" and not "${type}".`,
  );
}

function parseJson(reply: Reply, what: string): object {
  try {
    const value: unknown = JSON.parse(reply.body);
    if (value && typeof value === 'object') return value;
  } catch {
    // Reported below.
  }
  throw new Failed(`${what} does not hold a JSON object.`);
}

function readDataset(reply: Reply): Dataset {
  const path = '/data/public.json';
  expectReply(reply, path, 200, 'application/json');
  const data = parseJson(reply, path) as Partial<Dataset>;
  const series = Object.values(data.metrics ?? {});
  expect(series.length, `${path} holds no series.`);
  const isRow = (row: Partial<Dataset['metrics'][string]['rows'][number]> | null) =>
    isPeriod(String(row?.period)) && (row?.value === null || typeof row?.value === 'number');
  const isSeries = (item: Partial<Dataset['metrics'][string]> | null) =>
    typeof item?.name === 'string' &&
    typeof item.unit === 'string' &&
    Array.isArray(item.rows) &&
    item.rows.every(isRow);
  expect(series.every(isSeries) && data.sources, `${path} has an unexpected form.`);
  return data as Dataset;
}

/** 0 when nothing failed, 1 when a check failed, 3 when the site let the script see nothing. */
export const exitCode = ({ checks, closed }: SmokeReport): number =>
  checks.some((check) => check.verdict === 'fail') ? 1 : closed ? 3 : 0;

export const formatCheck = ({ name, verdict, detail }: Check): string =>
  `${verdict.padEnd(15)}${name}: ${detail}`;
