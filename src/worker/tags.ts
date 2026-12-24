/**
 * True when If-None-Match names this content: "*", or a list of tags. A tag may have become weak
 * (W/"...") on its way, because the host may compress the answer. It still names the same content.
 */
export function hasCurrentCopy(request: Request, tag: string): boolean {
  const header = request.headers.get('if-none-match');
  if (!header) return false;
  if (header.trim() === '*') return true;
  return [...header.matchAll(/(?:W\/)?"([^"]*)"/g)].some(([, known]) => known === tag);
}

/** A short hash of a text, in letters that may stand in a tag. */
export async function hashOf(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes).slice(0, 8)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
