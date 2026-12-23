// The pages in docs/refresh/, one for each extractor that needs more than docs/refresh.md says.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const guidePath = (extractor: string): string => `docs/refresh/${extractor}.md`;

export function readGuide(root: string, extractor: string): string | undefined {
  const path = join(root, guidePath(extractor));
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

/**
 * The first command in a page that runs its extractor, on one line. Only the page knows which files
 * have to be loaded together. Undefined when it has none.
 */
export function commandIn(guide: string, extractor: string): string | undefined {
  const start = `npm run ingest -- ${extractor} `;
  return [...guide.matchAll(/^ *```sh\n([^]*?)^ *```/gm)]
    .flatMap(([, block = '']) => block.replace(/\s*\\\n\s*/g, ' ').split('\n'))
    .map((line) => line.trim())
    .find((line) => line.startsWith(start));
}
