import type { DeepReadonly, Entity } from '../../../shared/types.ts';
import { formatPeriods, formatPeriodSpan } from '../../../shared/periods.ts';
import type { PublisherFile } from './publisher-files.tsx';

type Release = DeepReadonly<Entity.Release>;

/** A release as the table shows it. `months` are the ones whose figures come from it. */
export const publisherFile = (release: Release, months?: readonly string[]): PublisherFile => ({
  id: release.id,
  title: release.title,
  url: release.fileUrl,
  sha256: release.sha256,
  bytes: release.bytes,
  mediaType: release.mediaType,
  readOn: release.retrievedOn,
  ...(release.publisherDate ? { publishedOn: release.publisherDate } : {}),
  ...(release.notes ? { note: release.notes } : {}),
  months: months ? formatPeriods(months) : formatPeriodSpan(release.covers.from, release.covers.to),
});

/** The file with the newest months first. */
export const newestFirst = (releases: readonly Release[]): Release[] =>
  [...releases].sort(
    (a, b) => compare(b.covers.to, a.covers.to) || compare(b.covers.from, a.covers.from),
  );

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const formats: Readonly<Record<string, string>> = {
  'application/json': 'JSON',
  'application/pdf': 'PDF',
  'application/vnd.ms-excel': 'Excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
  'application/zip': 'ZIP',
  'text/csv': 'CSV',
  'text/html': 'Web page',
  'text/plain': 'Text',
};

/** "PDF" for "application/pdf". A type without a name here is given as it is. */
export const nameOfFormat = (mediaType: string): string =>
  Object.hasOwn(formats, mediaType) ? (formats[mediaType] ?? mediaType) : mediaType;
