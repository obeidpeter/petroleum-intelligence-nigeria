import { folders } from '../schema.ts';
import { fileOf, type Folder, type Parsed, type Report } from './shared.ts';

/** Fields that say when something happened. The others may name a day that is still to come. */
const pastDates = new Set([
  'checkedOn',
  'publishedOn',
  'publisherDate',
  'retrievedOn',
  'decidedOn',
  'reviewedOn',
  'lastVerified',
  'statusAsOf',
  'asOf',
]);

/**
 * A mistyped year in one of these dates would pass for a check that was never made. In checkedOn of
 * site.json it would also let in figures for months that are still to come.
 */
export function checkDates(data: Parsed, today: string, report: Report) {
  const visit = (file: string, path: string, value: unknown) => {
    if (typeof value !== 'object' || value === null) return;
    for (const [key, item] of Object.entries(value)) {
      const field = Array.isArray(value) ? `${path}[${key}]` : path ? `${path}.${key}` : key;
      const isPast = pastDates.has(key) || /^evidence\[\d+\]\.date$/.test(field);
      if (isPast && typeof item === 'string' && item > today)
        report(file, field, `${item} is in the future`);
      visit(file, field, item);
    }
  };
  visit('site.json', '', data.site);
  for (const folder of Object.keys(folders) as Folder[])
    for (const record of data[folder]) visit(fileOf(folder, record), '', record);
}
