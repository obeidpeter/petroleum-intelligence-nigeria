import type { Env } from './router.ts';

/** True when the platform's identity header names a user in the REVIEWER_USER_IDS setting. */
export function isReviewer(request: Request, env: Env): boolean {
  const identity = request.headers.get('oai-authenticated-user-id');
  if (!identity || !env.REVIEWER_USER_IDS) return false;
  return env.REVIEWER_USER_IDS.split(',')
    .map((value) => value.trim())
    .includes(identity);
}
