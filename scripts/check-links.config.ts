// How `npm run check:links` behaves towards the sites it visits.
import type { KeepOut, LinkPolicy } from './lib/check-links.ts';

/**
 * Places that ask automated tools to stay out, whatever their robots.txt says. Nothing in this
 * project may request them, also not after a redirect. Links that a reader clicks are fine.
 */
export const keepOut: KeepOut[] = [
  // The report list and the report files of the regulator.
  { host: 'www.nuprc.gov.ng', paths: ['/api/', '/upload/'] },
  // The portal of the 2025 licensing round. Its terms bar automated collection.
  { host: 'br2025.nuprc.gov.ng' },
];

export const linkPolicy: LinkPolicy = {
  keepOut,
  /** The pause after each request to a host. */
  pauseMs: 1000,
  timeoutMs: 20_000,
};
