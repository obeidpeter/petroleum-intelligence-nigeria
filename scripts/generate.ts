// Writes the *.gen.ts files: lists of the pages, the islands, assistant intents, published files and
// data extractors, and the packed list of ordinary words.
import { root } from './lib/bundle.ts';
import { writeIndexes } from './lib/indexes.ts';
import { writeWords } from './lib/words.ts';

try {
  await writeIndexes(root);
  await writeWords(root);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
