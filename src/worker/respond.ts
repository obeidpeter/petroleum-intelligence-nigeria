import { cacheControl, securityHeaders } from './headers.ts';

export const json = (data: unknown, status = 200): Response =>
  Response.json(data, {
    status,
    headers: { ...securityHeaders, 'Cache-Control': cacheControl.never },
  });

export const failure = (message: string, status: number): Response =>
  json({ error: message }, status);
