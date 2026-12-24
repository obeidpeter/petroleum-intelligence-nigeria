// The files that the site offers for a series or a table, and whether it may.
import type { Download } from '../../components/downloads/downloads.tsx';
import type { PageRequest } from '../../lib/page.ts';
import type { Site } from '../../lib/site.ts';

type Folder = 'series' | 'derived' | 'tables';

/** The address of a file. src/data/publish/ makes them. */
export const fileOf = (folder: Folder, id: string, format: 'csv' | 'json'): `/${string}` =>
  `/data/v1/${folder}/${id}.${format}`;

/** Every series and table with its months, its terms and its files, for a program. */
export const indexFile = '/data/v1/index.json';

/** True when one of the sources allows a link and no figures. Then the pages show none. */
export const isLinkOnly = (site: Site, sources: readonly string[]): boolean =>
  sources.some((id) => site.get('sources', id).terms.policy === 'link');

export function downloadsOf(
  folder: Folder,
  id: string,
  fileSize: PageRequest['fileSize'],
): Download[] {
  const [csv, json] = [fileOf(folder, id, 'csv'), fileOf(folder, id, 'json')];
  const what = folder === 'tables' ? 'The whole table' : 'Every month';
  return [
    { name: `${what}, for a spreadsheet`, format: 'CSV', href: csv, bytes: fileSize(csv) },
    { name: `${what}, for a program`, format: 'JSON', href: json, bytes: fileSize(json) },
  ];
}
