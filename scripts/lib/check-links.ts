import { join, posix } from 'node:path';
import type { DataFiles } from '../../src/data/validate.ts';
import { readDataFiles } from '../../src/data/load.ts';
import { validate } from '../../src/data/validate.ts';
import type { Entity } from '../../src/shared/types.ts';
import { describeFailure, isRedirect, Turns, userAgent } from './http.ts';
import { replaceFiles } from './import.ts';
import { toJsonFile } from './json.ts';
import { noRobots, parseRobots, unescapePath, type Robots } from './robots.ts';

/** A host, or some folders of it, that must never be requested automatically. */
export interface KeepOut {
  host: string;
  /** Folders such as "/upload/". Left out, the whole host is closed. */
  paths?: string[];
}

export interface LinkPolicy {
  keepOut: KeepOut[];
  /** The pause between two requests to a host. A site may ask for a longer one in robots.txt. */
  pauseMs: number;
  /** The longest pause that a site can ask for. */
  maxPauseMs: number;
  timeoutMs: number;
}

/** An address without its fragment, and the fields that hold it, such as "sources/oil.json url". */
export interface Address {
  url: string;
  usedBy: string[];
}

/**
 * dead: the site says that there is nothing at the address. unreachable: no usable answer, which
 * can have many reasons. not checked: automated tools are asked to stay out.
 */
export type Outcome = 'ok' | 'dead' | 'unreachable' | 'not checked';

export interface LinkResult extends Address {
  outcome: Outcome;
  /** The last HTTP status, when there was an answer. */
  status?: number;
  /** Every address that the request was sent on to, in order. */
  redirects: string[];
  /** Why the outcome is not "ok". */
  reason?: string;
}

const stayOut = 'the site asks automated tools to stay out';
const maxRedirects = 10;
const maxRobotsBytes = 500_000;
/** Hosts that are visited at the same time. */
const hostsAtOnce = 8;

// ---------- Finding the addresses ----------

/** Every address in the data, those of the sources first. */
export function collectAddresses(files: DataFiles): Address[] {
  const found = new Map<string, Address>();
  const visit = (value: unknown, file: string, field: string) => {
    if (typeof value === 'string') {
      if (!/^https?:\/\//i.test(value) || !URL.canParse(value)) return;
      const url = withoutFragment(value);
      const address = found.get(url) ?? { url, usedBy: [] };
      address.usedBy.push(`${file} ${field}`);
      found.set(url, address);
    } else if (Array.isArray(value))
      value.forEach((item, index) => visit(item, file, `${field}[${index}]`));
    else if (value && typeof value === 'object')
      for (const [key, item] of Object.entries(value))
        visit(item, file, field ? `${field}.${key}` : key);
  };
  const paths = Object.keys(files);
  const isSource = (path: string) => path.startsWith('sources/');
  for (const path of [...paths.filter(isSource), ...paths.filter((path) => !isSource(path))])
    visit(files[path], path, '');
  return [...found.values()];
}

function withoutFragment(address: string): string {
  const url = new URL(address);
  url.hash = '';
  return url.href;
}

// ---------- Visiting them ----------

/** True for a place on the list, however its address is written. */
export function isKeptOut(url: URL, keepOut: KeepOut[]): boolean {
  const hostName = (host: string) =>
    host
      .toLowerCase()
      .replace(/\.+$/, '')
      .replace(/^www\./, '');
  const paths = readings(url.pathname);
  return keepOut.some(
    ({ host, paths: folders }) =>
      hostName(host) === hostName(url.hostname) &&
      (!folders || folders.some((folder) => paths.some((path) => path.startsWith(folder)))),
  );
}

/** What a server may take the path for: escaped once, twice or more, and with ".." resolved. */
function readings(pathname: string): string[] {
  const found: string[] = [];
  let path = pathname;
  let before;
  do {
    const plain = `${path}/`.replace(/[\\/]+/g, '/').toLowerCase();
    found.push(plain, posix.normalize(plain));
    before = path;
    path = unescapePath(path);
  } while (path !== before);
  return found;
}

/** Visits every address once and returns the results in the same order. */
export async function checkLinks(addresses: Address[], policy: LinkPolicy): Promise<LinkResult[]> {
  const visitor = new Visitor(policy);
  const results = new Map<Address, LinkResult>();
  const byHost = new Map<string, Address[]>();
  for (const address of addresses) {
    const { host } = new URL(address.url);
    byHost.set(host, [...(byHost.get(host) ?? []), address]);
  }
  const waiting = [...byHost.values()];
  const work = async () => {
    for (let group = waiting.shift(); group; group = waiting.shift())
      for (const address of group)
        results.set(address, { ...address, ...(await visitor.visit(address.url)) });
  };
  await Promise.all(Array.from({ length: hostsAtOnce }, work));
  return addresses.map((address) => results.get(address) as LinkResult);
}

type Visit = Omit<LinkResult, keyof Address>;

/** Remembers, for one run, what each site asked for. */
class Visitor {
  readonly #policy: LinkPolicy;
  readonly #turns = new Turns();
  readonly #robots = new Map<string, Promise<Robots>>();
  readonly #pauses = new Map<string, number>();
  /** Hosts that answered 429. They get no further request in this run. */
  readonly #tooMany = new Set<string>();

  constructor(policy: LinkPolicy) {
    this.#policy = policy;
  }

  async visit(address: string): Promise<Visit> {
    const redirects: string[] = [];
    let url = new URL(address);
    try {
      for (;;) {
        await this.#checkWelcome(url);
        const { status, headers } = await this.#request(url);
        const location = isRedirect(status) ? headers.get('location') : null;
        if (location === null) return { ...judge(status), status, redirects };
        if (!URL.canParse(location, url))
          return {
            outcome: 'unreachable',
            status,
            redirects,
            reason: 'it redirects to no address',
          };
        url = new URL(withoutFragment(new URL(location, url).href));
        redirects.push(url.href);
        if (!/^https?:$/.test(url.protocol))
          return { outcome: 'unreachable', status, redirects, reason: 'it leaves the web' };
        if (redirects.length > maxRedirects)
          return { outcome: 'unreachable', status, redirects, reason: 'it redirects without end' };
      }
    } catch (error) {
      if (error instanceof NotWelcome)
        return { outcome: 'not checked', redirects, reason: error.message };
      return { outcome: 'unreachable', redirects, reason: describeFailure(error) };
    }
  }

  /** Throws NotWelcome when the address must not be requested. */
  async #checkWelcome(url: URL): Promise<void> {
    if (isKeptOut(url, this.#policy.keepOut)) throw new NotWelcome(stayOut);
    let robots = this.#robots.get(url.origin);
    if (!robots) this.#robots.set(url.origin, (robots = this.#readRobots(url.origin)));
    if (!(await robots).allows(url)) throw new NotWelcome(`${stayOut} (robots.txt)`);
  }

  async #readRobots(origin: string): Promise<Robots> {
    let url = new URL('/robots.txt', origin);
    for (let hop = 0; hop <= 5; hop++) {
      if (isKeptOut(url, this.#policy.keepOut)) break;
      const { status, headers, text } = await this.#twice(
        () => this.#send(url, 'GET', { readText: true }),
        () => this.#send(url, 'GET', { readText: true }),
      );
      const location = isRedirect(status) ? headers.get('location') : null;
      if (location !== null && URL.canParse(location, url)) {
        url = new URL(location, url);
        continue;
      }
      if (status === 429 || status >= 500)
        throw new NotWelcome(`its robots.txt could not be read (HTTP ${status})`);
      // A site without a readable file has no wishes.
      if (status !== 200) return noRobots;
      const robots = parseRobots(text, /; ([\w-]+)\//.exec(userAgent)?.[1] ?? '');
      if (robots.crawlDelay !== undefined)
        this.#pauses.set(
          new URL(origin).hostname,
          Math.max(
            this.#policy.pauseMs,
            Math.min(robots.crawlDelay * 1000, this.#policy.maxPauseMs),
          ),
        );
      return robots;
    }
    throw new NotWelcome('its robots.txt could not be read (redirects)');
  }

  /** HEAD, and a GET for the first bytes when the site does not answer HEAD properly. */
  async #request(url: URL): Promise<Answer> {
    const get = () => this.#send(url, 'GET');
    const answer = await this.#twice(() => this.#send(url, 'HEAD'), get);
    // Some sites answer HEAD with 404 or 500 although the page exists. A refusal is final.
    const refused = [401, 403, 429].includes(answer.status);
    if (answer.method === 'GET' || answer.status < 400 || refused) return answer;
    return this.#twice(get, get);
  }

  /** Tries once more when there was no answer at all. */
  async #twice(first: () => Promise<Answer>, second: () => Promise<Answer>): Promise<Answer> {
    try {
      return await first();
    } catch (error) {
      if (error instanceof NotWelcome) throw error;
      return second();
    }
  }

  #send(url: URL, method: 'GET' | 'HEAD', { readText = false } = {}): Promise<Answer> {
    const { hostname } = url;
    const pause = () => this.#pauses.get(hostname) ?? this.#policy.pauseMs;
    return this.#turns.take(hostname, pause, async () => {
      if (this.#tooMany.has(hostname))
        throw new NotWelcome('the site asked for fewer requests (HTTP 429)');
      const response = await fetch(url, {
        method,
        redirect: 'manual',
        headers: {
          'user-agent': userAgent,
          accept: '*/*',
          ...(method === 'GET' && !readText ? { range: 'bytes=0-1023' } : {}),
        },
        signal: AbortSignal.timeout(this.#policy.timeoutMs),
      });
      const { status, headers } = response;
      if (status === 429) this.#tooMany.add(hostname);
      const text = readText && status === 200 ? await readStart(response, maxRobotsBytes) : '';
      // A site may ignore the range and send a large file.
      if (!response.bodyUsed) await response.body?.cancel();
      return { method, status, headers, text };
    });
  }
}

interface Answer {
  method: 'GET' | 'HEAD';
  status: number;
  headers: Headers;
  text: string;
}

class NotWelcome extends Error {}

async function readStart(response: Response, limit: number): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    chunks.push(chunk);
    size += chunk.length;
    if (size >= limit) break;
  }
  return Buffer.concat(chunks).subarray(0, limit).toString('utf8');
}

function judge(status: number): Pick<LinkResult, 'outcome' | 'reason'> {
  if (status >= 200 && status < 300) return { outcome: 'ok' };
  if (status === 404 || status === 410)
    return { outcome: 'dead', reason: `there is nothing at the address (HTTP ${status})` };
  if (status === 401 || status === 403)
    return { outcome: 'unreachable', reason: `it refused an automated check (HTTP ${status})` };
  if (status === 429)
    return { outcome: 'unreachable', reason: 'the site asked for fewer requests (HTTP 429)' };
  return { outcome: 'unreachable', reason: `it answered with an error (HTTP ${status})` };
}

// ---------- Using the results ----------

const sourcesIn = (files: DataFiles) =>
  Object.entries(files).filter(([path]) => path.startsWith('sources/')) as [
    string,
    Entity.Source,
  ][];

/** The sources whose link worked at the last recorded check and is dead now. */
export function newlyDead(files: DataFiles, results: LinkResult[]): string[] {
  const dead = new Set(results.filter((item) => item.outcome === 'dead').map((item) => item.url));
  return sourcesIn(files)
    .filter(([, source]) => source.link.status === 'ok' && dead.has(withoutFragment(source.url)))
    .map(([path]) => path);
}

/** False when so few sites answered that the fault must lie with this computer. */
export function hasConnection(results: LinkResult[]): boolean {
  const tried = results.filter((item) => item.outcome !== 'not checked');
  const answered = tried.filter((item) => item.status !== undefined || item.redirects.length);
  return answered.length * 2 >= tried.length;
}

/**
 * Records the results in the `link` of each source whose address was checked, and changes nothing
 * else. A source that was not checked keeps its old record. Returns the paths of changed files.
 */
export async function recordResults(
  folder: string,
  results: LinkResult[],
  checkedOn: string,
): Promise<string[]> {
  const files = await readDataFiles(folder);
  const byUrl = new Map(results.map((result) => [result.url, result]));
  const changed = new Map<string, Entity.Source>();
  for (const [path, source] of sourcesIn(files)) {
    const result = byUrl.get(withoutFragment(source.url));
    if (!result || result.outcome === 'not checked') continue;
    const link = nextLink(source.link, result, result.outcome, checkedOn);
    if (JSON.stringify(link) !== JSON.stringify(source.link))
      changed.set(path, { ...source, link });
  }
  validate({ ...files, ...Object.fromEntries(changed) });
  const texts = new Map<string, string>();
  for (const [path, source] of changed)
    texts.set(path, await toJsonFile(source, join(folder, path)));
  await replaceFiles(folder, texts);
  return [...texts.keys()];
}

function nextLink(
  before: Entity.Source['link'],
  result: LinkResult,
  status: Entity.Source['link']['status'],
  checkedOn: string,
): Entity.Source['link'] {
  // A note written by hand stays until the check has something to say or the status changes.
  const kept = before.status === status && !before.note?.startsWith(redirectNote);
  const note = noteFor(result) ?? (kept ? before.note : undefined);
  return { status, checkedOn, ...(note === undefined ? {} : { note }) };
}

const redirectNote = 'Redirects to ';

function noteFor({ reason, redirects }: LinkResult): string | undefined {
  if (reason) return `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`;
  const last = redirects.at(-1);
  if (!last) return;
  // The part after "?" can hold the number of a visit, which has no place in public data.
  const { origin, pathname } = new URL(last);
  return `${redirectNote}${origin}${pathname}`;
}

const order: Outcome[] = ['dead', 'unreachable', 'not checked', 'ok'];

/** A table with the problems first, and a count of each outcome. */
export function formatResults(results: LinkResult[]): string {
  const lines = [`${'RESULT'.padEnd(13)}${'HTTP'.padEnd(6)}ADDRESS`];
  const detail = (text: string) => lines.push(`${''.padEnd(19)}${text}`);
  for (const outcome of order)
    for (const result of results.filter((item) => item.outcome === outcome)) {
      const status = String(result.status ?? '-');
      lines.push(`${outcome.padEnd(13)}${status.padEnd(6)}${result.url}`);
      for (const address of result.redirects) detail(`redirects to ${address}`);
      if (result.reason) detail(`${outcome}: ${result.reason}`);
      if (outcome !== 'ok') detail(`in ${result.usedBy.join(', ')}`);
    }
  const count = (outcome: Outcome) => results.filter((item) => item.outcome === outcome).length;
  lines.push('', order.map((outcome) => `${count(outcome)} ${outcome}`).join(', ') + '.');
  return lines.join('\n');
}
