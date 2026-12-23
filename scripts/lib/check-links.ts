import { join } from 'node:path';
import type { DataFiles } from '../../src/data/validate.ts';
import { readDataFiles } from '../../src/data/load.ts';
import { validate } from '../../src/data/validate.ts';
import type { Entity } from '../../src/shared/types.ts';
import { replaceFiles } from './import.ts';
import { toJsonFile } from './json.ts';
import { Visitor, withoutFragment, type VisitPolicy } from './visitor.ts';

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

// ---------- Visiting them ----------

/** Visits every address once and returns the results in the same order. */
export async function checkLinks(addresses: Address[], policy: VisitPolicy): Promise<LinkResult[]> {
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
        results.set(address, { ...address, ...(await visit(visitor, address.url)) });
  };
  await Promise.all(Array.from({ length: hostsAtOnce }, work));
  return addresses.map((address) => results.get(address) as LinkResult);
}

async function visit(visitor: Visitor, address: string): Promise<Omit<LinkResult, keyof Address>> {
  const arrival = await visitor.look(address);
  const { redirects } = arrival;
  if (arrival.state === 'answered')
    return { ...judge(arrival.status), status: arrival.status, redirects };
  if (arrival.state === 'not welcome')
    return { outcome: 'not checked', redirects, reason: arrival.reason };
  const { status, reason } = arrival;
  return { outcome: 'unreachable', ...(status && { status }), redirects, reason };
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
