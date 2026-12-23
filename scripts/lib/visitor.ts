// Requests to other sites, for the commands that check addresses. It keeps out of closed places,
// obeys robots.txt and leaves a pause after each request to a host. docs/operations.md explains it.
import { posix } from 'node:path';
import { describeFailure, isRedirect, Turns, userAgent } from './http.ts';
import { noRobots, parseRobots, unescapePath, type Robots } from './robots.ts';

/** A host, or some folders of it, that must never be requested automatically. */
export interface KeepOut {
  host: string;
  /** Folders such as "/upload/". Left out, the whole host is closed. */
  paths?: string[];
}

export interface VisitPolicy {
  keepOut: KeepOut[];
  /** The pause between two requests to a host. A site may ask for a longer one in robots.txt. */
  pauseMs: number;
  /** The longest pause that a site can ask for. */
  maxPauseMs: number;
  timeoutMs: number;
}

/** Where an address led. */
export type Arrival = {
  /** Every address that the request was sent on to, in order. */
  redirects: string[];
} & (
  | { state: 'answered'; url: URL; status: number; headers: Headers }
  /** Automated tools are asked to stay out, so there was no request. */
  | { state: 'not welcome'; reason: string }
  /** No usable answer. */
  | { state: 'failed'; status?: number; reason: string }
);

export const stayOut = 'the site asks automated tools to stay out';
const maxRedirects = 10;
const maxRobotsBytes = 500_000;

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

export function withoutFragment(address: string): string {
  const url = new URL(address);
  url.hash = '';
  return url.href;
}

/** What is wrong with an answer. Undefined when the page or file is there. */
export function describeStatus(status: number): { isGone: boolean; reason: string } | undefined {
  if (status >= 200 && status < 300) return undefined;
  if (status === 404 || status === 410)
    return { isGone: true, reason: `there is nothing at the address (HTTP ${status})` };
  const reason =
    status === 401 || status === 403
      ? 'it refused an automated check'
      : status === 429
        ? 'the site asked for fewer requests'
        : 'it answered with an error';
  return { isGone: false, reason: `${reason} (HTTP ${status})` };
}

/** Remembers, for one run, what each site asked for. */
export class Visitor {
  readonly #policy: VisitPolicy;
  readonly #turns = new Turns();
  readonly #robots = new Map<string, Promise<Robots>>();
  readonly #pauses = new Map<string, number>();
  /** Hosts that answered 429. They get no further request in this run. */
  readonly #tooMany = new Set<string>();

  constructor(policy: VisitPolicy) {
    this.#policy = policy;
  }

  /** Asks whether something is at the address, without loading it. */
  look(address: string, headers: Record<string, string> = {}): Promise<Arrival> {
    return this.#follow(address, (url) => this.#request(url, headers));
  }

  /**
   * Loads what is at the address and hands it over piece by piece. When there is more than the
   * limit, it is not complete: only the beginning is loaded, or nothing when the site gives the
   * size and no part is wanted.
   */
  async load(
    address: string,
    {
      maxBytes,
      timeoutMs,
      wantsPart = false,
    }: { maxBytes: number; timeoutMs: number; wantsPart?: boolean },
    take: (piece: Uint8Array) => void,
  ): Promise<Arrival & { isComplete: boolean }> {
    let isComplete = true;
    const arrival = await this.#follow(address, (url) =>
      this.#send(url, 'GET', {
        timeoutMs,
        // Without this the size that a site gives may be that of a compressed copy.
        headers: { 'accept-encoding': 'identity' },
        read: async (response) => {
          let size = 0;
          isComplete = Number(response.headers.get('content-length') ?? 0) <= maxBytes;
          if (!isComplete && !wantsPart) return;
          for await (const piece of (response.body ?? []) as AsyncIterable<Uint8Array>) {
            size += piece.length;
            isComplete = size <= maxBytes;
            if (!isComplete) return;
            take(piece);
          }
        },
      }),
    );
    return { ...arrival, isComplete };
  }

  /** Follows redirects, and asks at each address whether it may be requested. */
  async #follow(address: string, request: (url: URL) => Promise<Answer>): Promise<Arrival> {
    const redirects: string[] = [];
    let url = new URL(address);
    try {
      for (;;) {
        await this.#checkWelcome(url);
        const { status, headers } = await request(url);
        const location = isRedirect(status) ? headers.get('location') : null;
        if (location === null) return { state: 'answered', url, status, headers, redirects };
        const fail = (reason: string): Arrival => ({ state: 'failed', status, reason, redirects });
        if (!URL.canParse(location, url)) return fail('it redirects to no address');
        url = new URL(withoutFragment(new URL(location, url).href));
        redirects.push(url.href);
        if (!/^https?:$/.test(url.protocol)) return fail('it leaves the web');
        if (redirects.length > maxRedirects) return fail('it redirects without end');
      }
    } catch (error) {
      if (error instanceof NotWelcome)
        return { state: 'not welcome', reason: error.message, redirects };
      return { state: 'failed', reason: describeFailure(error), redirects };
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
      let text = '';
      const get = () =>
        this.#send(url, 'GET', {
          read: async (response) => void (text = await readStart(response, maxRobotsBytes)),
        });
      const { status, headers } = await this.#twice(get, get);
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
  async #request(url: URL, headers: Record<string, string>): Promise<Answer> {
    const get = () => this.#send(url, 'GET', { headers: { ...headers, range: 'bytes=0-1023' } });
    const answer = await this.#twice(() => this.#send(url, 'HEAD', { headers }), get);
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

  #send(
    url: URL,
    method: 'GET' | 'HEAD',
    {
      headers: extra = {},
      timeoutMs = this.#policy.timeoutMs,
      read,
    }: {
      headers?: Record<string, string>;
      timeoutMs?: number;
      /** Gets the answer when the status is 200. */
      read?: (response: Response) => Promise<void>;
    } = {},
  ): Promise<Answer> {
    const { hostname } = url;
    const pause = () => this.#pauses.get(hostname) ?? this.#policy.pauseMs;
    return this.#turns.take(hostname, pause, async () => {
      if (this.#tooMany.has(hostname))
        throw new NotWelcome('the site asked for fewer requests (HTTP 429)');
      const response = await fetch(url, {
        method,
        redirect: 'manual',
        headers: { 'user-agent': userAgent, accept: '*/*', ...extra },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const { status, headers } = response;
      if (status === 429) this.#tooMany.add(hostname);
      if (status === 200) await read?.(response);
      // A site may ignore the range and send a large file.
      if (!response.bodyUsed) await response.body?.cancel();
      return { method, status, headers };
    });
  }
}

interface Answer {
  method: 'GET' | 'HEAD';
  status: number;
  headers: Headers;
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
