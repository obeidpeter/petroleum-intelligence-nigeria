// The files given on the command line. What cannot be a file of a publisher is refused here, before
// an extractor reads it and gives a message about the layout.
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import type { InputFile } from '../ingest/extractor.ts';

/** The largest file of a publisher so far has 34 MB. */
const largestFile = 100 * 1024 * 1024;

/** The file cannot be used, whatever its layout is. */
export class InputError extends Error {
  override name = 'InputError';
}

/** A file as an extractor receives it. */
export const toInputFile = (name: string, bytes: Buffer): InputFile => ({
  name,
  bytes,
  sha256: createHash('sha256').update(bytes).digest('hex'),
});

/** Told from the first bytes, because the names and the headers of publishers are unreliable. */
export function mediaTypeOf(bytes: Buffer): string {
  const start = bytes.subarray(0, 1000).toString('latin1');
  if (start.startsWith('%PDF-')) return 'application/pdf';
  if (start.startsWith('PK'))
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (/^\s*[{[]/.test(start)) return 'application/json';
  if (/^(ï»¿)?\s*(<\?xml[^>]*>\s*|<!--.*?-->\s*)*<(!doctype html|html|head)\b/is.test(start))
    return 'text/html';
  if (start.includes('\0')) return 'application/octet-stream';
  return isCsv(start) ? 'text/csv' : 'text/plain';
}

/** Every whole line has as many commas as the first. One in quotes belongs to its cell. */
function isCsv(start: string): boolean {
  const lines = start.split('\n').slice(0, -1);
  const [first = 0, ...others] = lines.map(
    (line) => line.replace(/"[^"]*"/g, '').split(',').length,
  );
  return first > 1 && others.length > 0 && others.every((cells) => cells === first);
}

/** Reads a file and refuses one that is empty, cut off or a web page under another name. */
export async function readInputFile(path: string): Promise<InputFile> {
  const refuse = (reason: string): never => {
    throw new InputError(`${path} ${reason}`);
  };
  const info = await stat(path).catch((error: NodeJS.ErrnoException) =>
    refuse(error.code === 'ENOENT' ? 'does not exist' : `cannot be read: ${error.message}`),
  );
  if (!info.isFile()) refuse('is a folder, not a file');
  if (!info.size) refuse('is empty; download it again');
  if (info.size > largestFile)
    refuse(
      `has ${Math.round(info.size / 1024 / 1024)} MB, and files above 100 MB are not read; check that it is the right one`,
    );
  const bytes = await readFile(path);
  const type = mediaTypeOf(bytes);
  if (type === 'text/html' && !/\.html?$/i.test(path))
    refuse('is a web page, not the document; download it again in a browser');
  if (type === 'application/pdf' && !isWholePdf(bytes)) refuse('is cut off; download it again');
  return toInputFile(basename(path), bytes);
}

/** Every complete PDF ends with this mark. Some programs add a few bytes after it. */
export const isWholePdf = (bytes: Buffer): boolean => bytes.subarray(-1100).includes('%%EOF');
