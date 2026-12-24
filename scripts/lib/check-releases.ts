// Compares the publishers' files with their records in data/releases/, and looks on the pages of the
// publishers for the next ones. It keeps nothing. docs/operations.md explains it.
import { createHash } from 'node:crypto';
import type { Data } from '../../src/data/schema.ts';
import type { Entity } from '../../src/shared/types.ts';
import { linksIn, periodIn, shapeOf, type PageLink } from './file-names.ts';
import { mediaTypeOf } from './input-files.ts';
import { documentType, listPageOf, namesPage, pageOnly } from './publisher-files.ts';
import {
  describeStatus,
  isKeptOut,
  stayOut,
  Visitor,
  type Arrival,
  type VisitPolicy,
} from './visitor.ts';

export interface ReleasePolicy extends VisitPolicy {
  /** The largest file to load. */
  maxFileBytes: number;
  /** The most to load in one run, pages included. */
  maxRunBytes: number;
  maxPageBytes: number;
  /** For a whole file or page. */
  loadTimeoutMs: number;
}

/**
 * perhaps changed: the size is another one, but the file was not loaded, so nobody has compared it.
 * gone: the site says that there is nothing at the address. unclear: no usable answer, or a web
 * page in place of the file. not looked at: the reason says why.
 */
export type FileOutcome =
  'same' | 'changed' | 'perhaps changed' | 'gone' | 'unclear' | 'not looked at';

export interface FileResult {
  release: string;
  source: string;
  url: string;
  outcome: FileOutcome;
  /** How it was found out, or why it was not. */
  reason: string;
  /** What is at the address now, when it was loaded. */
  found?: { sha256: string; bytes: number };
  /** The notes of the record say that the publisher took the file away. */
  isNoted?: true;
  /** The site did not answer at all. */
  isSilent?: true;
  redirects: string[];
}

export interface NextFile {
  url: string;
  text: string;
  /** The month in its name, or the last month of the year in it. */
  period: string;
  /** The newest record of the same kind. */
  after: string;
}

export interface PageResult {
  url: string;
  sources: string[];
  outcome: 'looked at' | 'unclear' | 'not looked at';
  reason: string;
  isSilent?: true;
  /** The newest first. */
  next: NextFile[];
}

export interface ReleaseCheck {
  files: FileResult[];
  pages: PageResult[];
  loadedBytes: number;
}

type Records = Pick<Data, 'releases' | 'sources'>;

export async function checkReleases(data: Records, policy: ReleasePolicy): Promise<ReleaseCheck> {
  const run = new Run(data, policy);
  // The newest first, in case the limit of a run is reached.
  const releases = data.releases.toSorted((a, b) => (isNewer(a, b) ? -1 : 1));
  const files: FileResult[] = [];
  for (const release of releases) files.push(await run.checkFile(release));
  const pages: PageResult[] = [];
  for (const page of listPages(data)) pages.push(await run.checkPage(page));
  return { files, pages, loadedBytes: run.loadedBytes };
}

const isNewer = (a: Entity.Release, b: Entity.Release): boolean =>
  `${a.covers.to} ${a.retrievedOn} ${a.id}` > `${b.covers.to} ${b.retrievedOn} ${b.id}`;

/** False when no address gave any answer, so that the fault must lie with this computer. */
export function hasConnection({ files, pages }: ReleaseCheck): boolean {
  const tried = [...files, ...pages].filter(({ outcome }) => outcome !== 'not looked at');
  return tried.length < 2 || tried.some(({ isSilent }) => !isSilent);
}

const runLimit = (bytes: number) =>
  `one run loads ${megabytes(bytes)} at most, and that is used up`;
const megabytes = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** One run of the command, with its limits. */
class Run {
  readonly #data: Records;
  readonly #policy: ReleasePolicy;
  readonly #visitor: Visitor;
  /** Every address that a record names. */
  readonly #known: Set<string>;
  loadedBytes = 0;

  constructor(data: Records, policy: ReleasePolicy) {
    this.#data = data;
    this.#known = new Set([
      ...data.releases.map(({ fileUrl }) => fileUrl),
      ...data.sources.map(({ url }) => url),
    ]);
    this.#policy = policy;
    this.#visitor = new Visitor(policy);
  }

  async checkFile(release: Entity.Release): Promise<FileResult> {
    const { releases, sources } = this.#data;
    const { id, source, fileUrl: url, notes = '' } = release;
    const own = { release: id, source, url };
    const skip = (reason: string): FileResult => ({
      ...own,
      outcome: 'not looked at',
      reason,
      redirects: [],
    });
    if (isKeptOut(new URL(url), this.#policy.keepOut)) return skip(stayOut);
    const publisher = sources.find((item) => item.id === source);
    if (namesPage(release, publisher)) return skip(pageOnly);
    const newer = releases.find((item) => item.fileUrl === url && isNewer(item, release));
    if (newer) return skip(`${newer.id} is a later version of the file at the same address`);

    const result = { ...own, ...(await this.#compare(release)) };
    const isNoted =
      result.outcome === 'gone' && /\b(removed|withdr[ae]wn?|taken down)\b/i.test(notes);
    return isNoted ? { ...result, isNoted } : result;
  }

  /** Loads the file only when its size or its date is not the one in the record. */
  async #compare(release: Entity.Release): Promise<Omit<FileResult, 'release' | 'source' | 'url'>> {
    // A compressed answer would have another size than the file.
    const arrival = await this.#visitor.look(release.fileUrl, { 'accept-encoding': 'identity' });
    const { redirects } = arrival;
    const failure = judge(arrival);
    if (failure) return { ...failure, redirects };
    const doubt = findDoubt(arrival as Answered, release);
    if (doubt.isSame) return { outcome: 'same', reason: doubt.reason, redirects };

    const { maxFileBytes, maxRunBytes } = this.#policy;
    const left = maxRunBytes - this.loadedBytes;
    const notLoaded = (why: string) => ({
      outcome: doubt.isOtherSize ? ('perhaps changed' as const) : ('unclear' as const),
      reason: `${doubt.reason}, and it was not loaded: ${why}`,
      redirects,
    });
    const tooLarge = notLoaded(`it is larger than ${megabytes(maxFileBytes)}`);
    const runIsFull = notLoaded(runLimit(maxRunBytes));
    if (left <= 0) return runIsFull;

    // Some sites give a wrong size when they are only asked for it. The size that comes with the
    // file decides whether it is too large, and then nothing of it is loaded.
    const hash = createHash('sha256');
    const start: Uint8Array[] = [];
    let bytes = 0;
    const loaded = await this.#load(release.fileUrl, { maxBytes: maxFileBytes }, (piece) => {
      if (bytes < 1000) start.push(piece);
      bytes += piece.length;
      hash.update(piece);
    });
    const problem = judge(loaded);
    if (problem) return { ...problem, redirects: loaded.redirects };
    if (!loaded.isComplete) return left < maxFileBytes ? runIsFull : tooLarge;
    if (!bytes) return { outcome: 'unclear', reason: 'the site gave an empty file', redirects };
    const sha256 = hash.digest('hex');
    const found = { sha256, bytes };
    if (sha256 === release.sha256)
      return {
        outcome: 'same',
        reason: `${doubt.reason}, but the checksum is the same`,
        found,
        redirects,
      };
    if (mediaTypeOf(Buffer.concat(start)) === 'text/html' && release.mediaType !== 'text/html')
      return { outcome: 'unclear', reason: 'a web page is in the place of the file', redirects };
    return {
      outcome: 'changed',
      reason: `${doubt.reason}, and so is the checksum`,
      found,
      redirects,
    };
  }

  async checkPage({ url, sources, known, reason }: ListPage): Promise<PageResult> {
    const page = { url, sources, next: [] };
    const skip = (why: string): PageResult => ({ ...page, outcome: 'not looked at', reason: why });
    const { keepOut, maxPageBytes, maxRunBytes } = this.#policy;
    if (reason) return skip(reason);
    // The pages list files that nobody but a person may look at.
    if (known.every((file) => isKeptOut(new URL(file.url), keepOut))) return skip(stayOut);
    if (this.loadedBytes >= maxRunBytes) return skip(runLimit(maxRunBytes));

    const pieces: Uint8Array[] = [];
    const limits = { maxBytes: maxPageBytes, wantsPart: true };
    const loaded = await this.#load(url, limits, (piece) => pieces.push(piece));
    const problem = judge(loaded);
    if (problem?.outcome === 'not looked at') return skip(problem.reason);
    if (problem) return { ...page, ...problem, outcome: 'unclear' };
    const base = loaded.state === 'answered' ? loaded.url : new URL(url);
    const links = linksIn(Buffer.concat(pieces).toString('utf8'), base);
    const files = links.filter((link) => documentType(link.url));
    const next = findNext(files, known, this.#known);
    const cut = loaded.isComplete ? '' : `; only the first ${megabytes(maxPageBytes)} were read`;
    if (!files.length)
      return {
        ...page,
        outcome: 'unclear',
        reason: `it has no links to files, so it may load them with a script${cut}`,
      };
    const count = next.length ? `${next.length} may be new` : 'none looks like a new one';
    return {
      ...page,
      outcome: 'looked at',
      reason: `${files.length} links to files, ${count}${cut}`,
      next,
    };
  }

  /** Loads within the limit of the run and counts what was loaded. */
  #load(
    url: string,
    { maxBytes, wantsPart }: { maxBytes: number; wantsPart?: boolean },
    take: (piece: Uint8Array) => void,
  ) {
    const { maxRunBytes, loadTimeoutMs: timeoutMs } = this.#policy;
    const limits = {
      maxBytes: Math.min(maxBytes, maxRunBytes - this.loadedBytes),
      timeoutMs,
      ...(wantsPart && { wantsPart }),
    };
    return this.#visitor.load(url, limits, (piece) => {
      this.loadedBytes += piece.length;
      take(piece);
    });
  }
}

type Answered = Extract<Arrival, { state: 'answered' }>;

/** What to say when an address gives no file. Undefined when it gives one. */
function judge(arrival: Arrival): Pick<FileResult, 'outcome' | 'reason' | 'isSilent'> | undefined {
  if (arrival.state === 'not welcome') return { outcome: 'not looked at', reason: arrival.reason };
  if (arrival.state === 'failed') {
    const isSilent = arrival.status === undefined && !arrival.redirects.length;
    return { outcome: 'unclear', reason: arrival.reason, ...(isSilent && { isSilent }) };
  }
  const problem = describeStatus(arrival.status);
  return problem && { outcome: problem.isGone ? 'gone' : 'unclear', reason: problem.reason };
}

interface Doubt {
  /** Nothing speaks for another file. */
  isSame: boolean;
  isOtherSize: boolean;
  /** The size that the site gives. */
  bytes: number | undefined;
  reason: string;
}

/** Compares the size and the date that the site gives with the record. */
function findDoubt({ status, headers }: Answered, release: Entity.Release): Doubt {
  const bytes = sizeIn(status, headers);
  const time = Date.parse(headers.get('last-modified') ?? '');
  const day = Number.isNaN(time) ? undefined : new Date(time).toISOString().slice(0, 10);
  const isOtherSize = bytes !== undefined && bytes !== release.bytes;
  const isNewer = day !== undefined && day > release.retrievedOn;
  const isUnknown = bytes === undefined && day === undefined;
  const reason = isOtherSize
    ? `the size is ${bytes} bytes and not ${release.bytes}`
    : isNewer
      ? `the file has the date ${day}`
      : isUnknown
        ? 'the site gives neither a size nor a date'
        : [
            ...(bytes === undefined ? [] : ['the size is the same']),
            ...(day === undefined ? [] : [`it has not changed since ${day}`]),
          ].join(', and ');
  return { isSame: !isOtherSize && !isNewer && !isUnknown, isOtherSize, bytes, reason };
}

function sizeIn(status: number, headers: Headers): number | undefined {
  const encoding = headers.get('content-encoding') ?? 'identity';
  // The answer to a request for the first bytes gives the whole size at the end.
  const text =
    status === 206
      ? /\/(\d+)$/.exec(headers.get('content-range') ?? '')?.[1]
      : headers.get('content-length');
  return encoding === 'identity' && text ? Number(text) : undefined;
}

// ---------- The next files ----------

interface KnownFile {
  url: string;
  /** The last month in its name, or the last one that it covers. */
  period: string;
  record: string;
}

interface ListPage {
  url: string;
  sources: string[];
  known: KnownFile[];
  /** Why the page cannot tell anything. */
  reason?: string;
}

/** The pages on which the publishers list the files that records in data/ name. */
function listPages({ releases, sources }: Records): ListPage[] {
  const pages = new Map<string, ListPage>();
  for (const source of sources) {
    const own = releases.filter((release) => release.source === source.id);
    const known: KnownFile[] = own
      .filter(({ fileUrl }) => documentType(fileUrl))
      .map(({ id, fileUrl, covers }) => ({
        url: fileUrl,
        period: periodIn(nameOf(fileUrl)) ?? covers.to,
        record: id,
      }));
    // A source may be a document itself, such as the edition of a year.
    const period = documentType(source.url) && periodIn(nameOf(source.url));
    if (source.catalogue && period) known.push({ url: source.url, period, record: source.id });
    if (!own.length && !known.length) continue;
    const url = listPageOf(source);
    const page = pages.get(url) ?? { url, sources: [], known: [] };
    page.sources.push(source.id);
    page.known.push(...known);
    if (page.known.length) delete page.reason;
    else
      page.reason = own.every((release) => namesPage(release, source))
        ? pageOnly
        : 'the publisher replaces the file at the same address';
    pages.set(url, page);
  }
  return [...pages.values()];
}

const nameOf = (url: string) => new URL(url).pathname.split('/').at(-1) ?? '';

/** Links to files in the same folder, named like a known one, with a later month or year. */
function findNext(links: PageLink[], known: KnownFile[], addresses: Set<string>): NextFile[] {
  const newest = new Map<string, KnownFile>();
  for (const file of known) {
    const shape = shapeOf(file.url);
    const other = newest.get(shape);
    if (!other || file.period > other.period) newest.set(shape, file);
  }
  return links
    .flatMap(({ url, text }): NextFile[] => {
      const last = newest.get(shapeOf(url));
      const period = periodIn(nameOf(url)) ?? periodIn(text);
      return last && period && period > last.period && !addresses.has(url)
        ? [{ url, text, period, after: last.record }]
        : [];
    })
    .sort((a, b) => (a.period > b.period ? -1 : 1));
}

// ---------- The output ----------

const order: FileOutcome[] = [
  'changed',
  'perhaps changed',
  'gone',
  'unclear',
  'same',
  'not looked at',
];

/** What was found, what to do about it, and what was not looked at. */
export function formatReleases({ files, pages, loadedBytes }: ReleaseCheck): string {
  const sections: string[][] = [];
  const next = pages.flatMap((page) => page.next.map((file) => ({ ...file, page: page.url })));
  if (next.length)
    sections.push([
      `FILES THAT MAY BE NEW (${next.length})`,
      'Open the page, and load the file as docs/refresh.md says when it is the next one.',
      ...next.map(({ url, text, after }) => `  ${url}\n      "${text}", after ${after}`),
    ]);
  const seen = files.filter(({ outcome }) => outcome !== 'not looked at');
  if (seen.length)
    sections.push([
      `FILES OF THE RELEASES (${seen.length})`,
      ...order.flatMap((outcome) =>
        seen
          .filter((file) => file.outcome === outcome)
          .flatMap((file) => [
            `  ${outcome.padEnd(15)} ${file.release}`,
            `      ${file.url}`,
            ...file.redirects.map((url) => `      redirects to ${url}`),
            `      ${file.reason}${file.isNoted ? ', as its record says' : ''}`,
            ...(outcome === 'changed' && file.found
              ? [`      now ${file.found.bytes} bytes, ${file.found.sha256}`]
              : []),
          ]),
      ),
    ]);
  const read = pages.filter(({ outcome }) => outcome !== 'not looked at');
  if (read.length)
    sections.push([
      `PAGES THAT LIST THE FILES (${read.length})`,
      ...read.map(({ url, reason }) => `  ${url}\n      ${reason}`),
    ]);
  const skipped = [...files, ...pages].filter(({ outcome }) => outcome === 'not looked at');
  if (skipped.length) {
    const reasons = new Set(skipped.map(({ reason }) => reason));
    sections.push([
      `NOT LOOKED AT (${skipped.length})`,
      ...[...reasons].flatMap((reason) => [
        `  ${reason}:`,
        ...skipped.filter((item) => item.reason === reason).map(({ url }) => `    ${url}`),
      ]),
    ]);
  }
  const count = (outcome: FileOutcome) => files.filter((file) => file.outcome === outcome).length;
  const summary = files.length
    ? `${order.map((outcome) => `${count(outcome)} ${outcome}`).join(', ')}. Loaded ${megabytes(loadedBytes)} and kept nothing.`
    : 'There are no records in data/releases/.';
  return [...sections.map((lines) => lines.join('\n')), summary].join('\n\n');
}
