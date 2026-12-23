import { cacheControl } from './headers.ts';

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers: { 'Cache-Control': cacheControl.never, ...headers } });

export const failure = (
  message: string,
  status: number,
  headers?: Record<string, string>,
): Response => json({ error: message }, status, headers);

/** Thrown to refuse a request with a reason that the visitor may read. */
export class Refusal extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
