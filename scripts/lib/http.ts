import { setTimeout as sleep } from 'node:timers/promises';

/** Sent with every request from a script. It names neither the project nor its owner. */
export const userAgent = 'Mozilla/5.0 (compatible; public-data-check/1.0)';

/** Throws when Node has been told to accept any certificate. */
export function requireCertificateChecks(env: NodeJS.ProcessEnv = process.env): void {
  if (env['NODE_TLS_REJECT_UNAUTHORIZED'] === '0')
    throw new Error(
      'NODE_TLS_REJECT_UNAUTHORIZED=0 turns certificate checking off. Unset it and try again.',
    );
}

export const isRedirect = (status: number): boolean => [301, 302, 303, 307, 308].includes(status);

const tooSlow = 'it did not answer in time';

const knownFailures: Record<string, string> = {
  ENOTFOUND: 'its host name was not found',
  EAI_AGAIN: 'its host name could not be looked up',
  ECONNREFUSED: 'it refused the connection',
  ECONNRESET: 'it closed the connection',
  UND_ERR_SOCKET: 'it closed the connection',
  ETIMEDOUT: tooSlow,
  UND_ERR_CONNECT_TIMEOUT: tooSlow,
};

/** Why fetch() failed, in words. The messages of Node often say only "fetch failed". */
export function describeFailure(error: unknown): string {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause.name === 'TimeoutError') return tooSlow;
    const code = 'code' in cause && typeof cause.code === 'string' ? cause.code : '';
    if (/CERT|SIGNATURE|ERR_TLS|ERR_SSL|EPROTO/.test(code))
      return `its certificate or secure connection could not be verified (${code})`;
    if (knownFailures[code]) return knownFailures[code];
    if (!(cause.cause instanceof Error)) return `the request failed (${code || cause.message})`;
  }
  return 'the request failed';
}

/** The whole time to wait was used up, and the next request may take as long. */
export const isTimeout = (error: unknown): boolean => describeFailure(error) === tooSlow;

/** Runs tasks for the same host one after the other, with a pause between them. */
export class Turns {
  /** When the last task for a host ended, whether it worked or not. */
  readonly #lastEnd = new Map<string, Promise<number>>();

  /** The pause is asked for again while waiting, because the task before may make it longer. */
  take<T>(host: string, pauseMs: () => number, task: () => Promise<T>): Promise<T> {
    const lastEnd = this.#lastEnd.get(host);
    const result = (async () => {
      const end = await lastEnd;
      if (end !== undefined)
        for (let rest; (rest = end + pauseMs() - performance.now()) > 0;)
          await sleep(Math.ceil(rest));
      return task();
    })();
    const now = () => performance.now();
    this.#lastEnd.set(host, result.then(now, now));
    return result;
  }
}
