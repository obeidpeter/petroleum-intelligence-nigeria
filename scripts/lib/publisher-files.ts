// What the records in data/ say about the files of the publishers and the pages that list them.
import type { Entity } from '../../src/shared/types.ts';
import { isKeptOut, stayOut, type KeepOut } from './visitor.ts';

const extension = /\.(pdf|xlsx?|xlsm|csv|tsv|ods|docx?|zip|json|xml|txt)$/i;

/** ".pdf" for an address that ends in the name of a document, and undefined for a page. */
export const documentType = (address: string): string | undefined =>
  extension.exec(new URL(address).pathname)?.[0].toLowerCase();

/** The page on which the next file appears. */
export const listPageOf = ({ url, catalogue }: Pick<Entity.Source, 'url' | 'catalogue'>): string =>
  documentType(url) ? (catalogue ?? url) : url;

/** The record gives the page and not the file, for example because the file can name people. */
export const namesPage = (
  { fileUrl }: Pick<Entity.Release, 'fileUrl'>,
  source: Pick<Entity.Source, 'url' | 'catalogue'> | undefined,
): boolean => fileUrl === source?.url || fileUrl === source?.catalogue;

export const pageOnly = 'the record gives the page and not the file';

/** Why only a person may download the next file, as far as the records tell. */
export function whyByHand(
  release: Pick<Entity.Release, 'fileUrl'> | undefined,
  source: Pick<Entity.Source, 'url' | 'catalogue'>,
  keepOut: KeepOut[],
): string | undefined {
  const places = [listPageOf(source), ...(release ? [release.fileUrl] : [source.url])];
  if (places.some((address) => isKeptOut(new URL(address), keepOut))) return stayOut;
  return release && namesPage(release, source) ? pageOnly : undefined;
}
