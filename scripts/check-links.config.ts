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
  // Their robots.txt closed them to every automated tool, or to some by name, on 23 December 2026.
  // They stay closed when that file cannot be read. "www." makes no difference.
  { host: 'ncdmb.gov.ng' },
  { host: 'cms1977.nnpcgroup.com' },
  { host: 'download.geonames.org' },
  { host: 'opacrefineries.com' },
  { host: 'yinson.com' },
];

export const linkPolicy: LinkPolicy = {
  keepOut,
  pauseMs: 1000,
  maxPauseMs: 60_000,
  timeoutMs: 20_000,
};
