import type { Env } from './router.ts';

/** Letters, digits and the signs that ids and mail addresses use. No spaces, quotes or wildcards. */
const wellFormedId = /^[\w.:@|/+=-]+$/;

/**
 * True when the platform's identity header names a user in the REVIEWER_USER_IDS setting.
 *
 * Nobody is a reviewer by default, and that must stay so. The host does not document this header,
 * and does not say whether it removes a copy that a visitor sends. If it does not, anyone who knows
 * a listed id can claim to be that person. So leave the setting out of a published site until a
 * test there has shown that a made-up identity is refused.
 *
 * The setting is a list of ids with commas between them. If any part of it does not look like an
 * id, the whole setting counts as a mistake and nobody is a reviewer.
 */
export function isReviewer(request: Request, env: Env | null | undefined): boolean {
  const identity = request.headers.get('oai-authenticated-user-id');
  const setting = env?.REVIEWER_USER_IDS;
  if (!identity || typeof setting !== 'string') return false;
  const ids = setting.split(',').map((id) => id.trim());
  return ids.every((id) => wellFormedId.test(id)) && ids.includes(identity);
}
