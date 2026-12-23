// Checks a published copy of the site from outside, with the requests that any visitor could make.
import { setTimeout as sleep } from 'node:timers/promises';
import type { AskResponse } from '../../src/assistant/contract.ts';
import { formatNumber } from '../../src/shared/format.ts';
import { isPublished } from '../../src/shared/observation.ts';
import { formatPeriod } from '../../src/shared/periods.ts';
import type { Answer, Dataset } from '../../src/shared/types.ts';
import { describeFailure, isRedirect, userAgent } from './http.ts';

export type Verdict = 'pass' | 'fail' | 'check by hand';

export interface Check {
  name: string;
  verdict: Verdict;
  detail: string;
}

export interface SmokeOptions {
  /** Only the origin counts. */
  address: URL;
  /** The months each series should have, by series id. */
  expectedMonths: Record<string, string[]>;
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
  /** The site answers only visitors who have signed in, so nothing could be checked. */
  signIn: boolean;
}

interface Reply {
  status: number;
  type: string;
  headers: Headers;
  body: string;
}

const siteTitle = 'Petroleum Intelligence Nigeria';
/** The header in which the platform names a signed-in visitor. The id belongs to nobody. */
const madeUpIdentity = { 'oai-authenticated-user-id': 'made-up-id-for-a-check' };
const asJson = { 'content-type': 'application/json' };
const wantsPage = { accept: 'text/html,application/xhtml+xml' };
const oneDay = 86_400;

/** Ends a check with "fail" and the reason. */
class Failed extends Error {}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Failed(message);
}

export async function smoke(options: SmokeOptions): Promise<SmokeReport> {
  const { address, expectedMonths, securityHeaders, expectVersion, accessToken } = options;

  const send = async (path: string, init: RequestInit = {}): Promise<Reply> => {
    const response = await fetch(new URL(path, address.origin), {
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
    return {
      status: response.status,
      type: response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '',
      headers: response.headers,
      body: await response.text(),
    };
  };

  let page: Reply;
  try {
    page = await send('/', { headers: wantsPage });
  } catch (error) {
    return {
      signIn: false,
      checks: [
        {
          name: 'Page loads',
          verdict: 'fail',
          detail: `No answer from the site: ${describeFailure(error)}. The other checks did not run.`,
        },
      ],
    };
  }

  const steps = makeSteps({ page, send, expectedMonths, securityHeaders, expectVersion });
  const gate = signInReason(page, address);
  if (gate)
    return {
      signIn: true,
      checks: steps.map(({ name }) => ({ name, verdict: 'check by hand', detail: gate })),
    };

  const checks: Check[] = [];
  for (const { name, run } of steps) {
    try {
      const result = await run();
      checks.push({
        name,
        ...(typeof result === 'string' ? { verdict: 'pass', detail: result } : result),
      });
    } catch (error) {
      const detail =
        error instanceof Failed ? error.message : `No answer: ${describeFailure(error)}.`;
      checks.push({ name, verdict: 'fail', detail });
    }
    await sleep(options.pauseMs ?? 100);
  }
  return { signIn: false, checks };
}

/** Says why the first page looks like a request to sign in, if it does. */
function signInReason({ status, headers, type, body }: Reply, address: URL): string | undefined {
  if (status === 401 || status === 403)
    return `The site answered HTTP ${status}. It lets only signed-in visitors in.`;
  const location = isRedirect(status) ? headers.get('location') : null;
  if (location !== null && URL.canParse(location, address)) {
    const { host, pathname } = new URL(location, address);
    if (/\b(sign-?in|log-?in|accounts?|auth|oauth2?|sso)\b/i.test(`${host}${pathname}`))
      return `The site sends visitors to a sign-in page at ${host}.`;
  }
  if (status === 200 && type === 'text/html' && !body.includes(siteTitle))
    if (/\b(sign|log) ?in\b/i.test(body)) return 'The site answered with a sign-in page.';
  return undefined;
}

interface Site {
  /** The answer for "/", already loaded. */
  page: Reply;
  send: (path: string, init?: RequestInit) => Promise<Reply>;
}

interface Step {
  name: string;
  /** Returns the detail of a pass, or a verdict of its own. */
  run: () => Promise<string | Omit<Check, 'name'>>;
}

function makeSteps({
  page,
  send,
  expectedMonths,
  securityHeaders,
  expectVersion,
}: Site & Pick<SmokeOptions, 'expectedMonths' | 'securityHeaders' | 'expectVersion'>): Step[] {
  const assets = assetPaths(page.body);
  // Loaded once for all the checks that need them.
  const loaded = new Map<string, Promise<Reply>>();
  const load = (path: string) => {
    const reply = loaded.get(path) ?? send(path);
    loaded.set(path, reply);
    return reply;
  };
  const published = async () => readDataset(await load('/data/public.json'));

  return [
    {
      name: 'Page loads',
      async run() {
        expectReply(page, '/', 200, 'text/html');
        expect(page.body.includes(`<title>${siteTitle}`), 'The page has another title.');
        return `HTTP 200, ${page.type}.`;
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
        for (const path of assets) {
          const reply = await load(path);
          expectReply(reply, path, 200, assetTypes[path.split('.').at(-1) ?? '']);
          expect(reply.body, `${path} is empty.`);
        }
        return `${assets.join(', ')}.`;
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
      name: 'Security headers',
      async run() {
        const paths = ['/', ...assets.slice(0, 1), '/data/public.json', '/api/permissions'];
        const plain = (value: string | null | undefined) => value?.replace(/\s+/g, ' ').trim();
        for (const path of paths) {
          const { headers } = path === '/' ? page : await load(path);
          for (const [name, value] of Object.entries(securityHeaders)) {
            const received = headers.get(name);
            expect(received !== null, `${path} arrives without ${name}.`);
            expect(
              plain(received) === plain(value),
              `${path} has "${name}: ${received}" and not "${value}".`,
            );
          }
        }
        return `${Object.keys(securityHeaders).join(', ')} arrive unchanged.`;
      },
    },
    {
      name: 'Published data',
      async run() {
        const { metrics } = await published();
        for (const [id, expected] of Object.entries(expectedMonths)) {
          const months = metrics[id]?.rows.map((row) => row.period);
          expect(months, `The series "${id}" is missing.`);
          const missing = expected.filter((month) => !months.includes(month));
          const extra = months.filter((month) => !expected.includes(month));
          expect(
            !missing.length && !extra.length,
            `The series "${id}" differs from data/ in this project: ` +
              `${missing.join(', ') || 'nothing'} missing, ${extra.join(', ') || 'nothing'} extra.`,
          );
        }
        const all = Object.values(expectedMonths).flat().sort();
        return `${Object.keys(expectedMonths).length} series, ${all[0]} to ${all.at(-1)}, as in data/.`;
      },
    },
    {
      name: 'Assistant answers with a published figure',
      async run() {
        const { metrics } = await published();
        for (const [id, { name, unit, rows }] of Object.entries(metrics)) {
          const row = rows.filter(isPublished).at(-1);
          if (!row) continue;
          const month = formatPeriod(row.period);
          const question = `What was ${name} in ${month}?`;
          const reply = await send('/api/ask', {
            method: 'POST',
            headers: asJson,
            body: JSON.stringify({ question }),
          });
          expectReply(reply, '/api/ask', 200, 'application/json');
          const figure = `${formatNumber(row.value)} ${unit}`;
          const problem = gradeAnswer(parseJson(reply, '/api/ask'), id, row.period, row.value);
          expect(!problem, `"${question}" should give ${figure}. ${problem}`);
          return `"${question}" gives ${figure}, as published.`;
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
  ];
}

const assetTypes: Record<string, string> = {
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
};

/** The scripts, stylesheets and icons that the page names on this site. */
function assetPaths(html: string): string[] {
  const paths = new Set<string>();
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    if (/^<link/i.test(tag) && !/\brel="?(?:stylesheet|modulepreload|icon)\b/i.test(tag)) continue;
    const path = /\b(?:src|href)="(\/(?!\/)[^"]*)"/i.exec(tag)?.[1];
    if (path) paths.add(path);
  }
  return [...paths];
}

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
  expectReply(reply, '/data/public.json', 200, 'application/json');
  const data = parseJson(reply, '/data/public.json') as Partial<Dataset>;
  const rows = Object.values(data.metrics ?? {}).map((metric) => metric?.rows);
  expect(rows.length && rows.every(Array.isArray), '/data/public.json holds no series.');
  return data as Dataset;
}

/** Returns what is wrong with the answer. Reads the form of the first and the new assistant. */
function gradeAnswer(
  answer: Partial<AskResponse & Answer>,
  series: string,
  period: string,
  value: number,
): string | undefined {
  const title = `The answer is "${answer.title ?? ''}"`;
  if (answer.kind !== undefined && answer.kind !== 'answer') return `${title} (${answer.kind}).`;
  const measures = answer.query?.measures ?? [answer.metric];
  const periods = answer.query?.periods ?? answer.periods ?? [];
  if (String(measures) !== series) return `${title}, about another series.`;
  if (String(periods) !== period) return `${title}, about ${String(periods) || 'no month'}.`;

  const texts = (answer.lines ?? []).map((line) => line.text);
  const figures: string[] = [];
  for (const block of answer.blocks ?? [])
    if (block.type === 'stat') figures.push(String(block.value));
    else if (block.type === 'text' || block.type === 'calc') texts.push(block.text);
  figures.push(...texts.flatMap((text) => text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []));
  return figures.some((figure) => isRounded(figure.replaceAll(',', ''), value))
    ? undefined
    : `${title}, without that figure.`;
}

/** "1700.5" and "1701" are the value 1700.52 with fewer digits. */
const isRounded = (figure: string, value: number): boolean =>
  Number(figure) === Number(value.toFixed(figure.split('.')[1]?.length ?? 0));

/** 0 when everything passed, 1 when a check failed, 3 when sign-in prevented the checks. */
export const exitCode = ({ checks, signIn }: SmokeReport): number =>
  checks.some((check) => check.verdict === 'fail') ? 1 : signIn ? 3 : 0;

export const formatCheck = ({ name, verdict, detail }: Check): string =>
  `${verdict.padEnd(15)}${name}: ${detail}`;
