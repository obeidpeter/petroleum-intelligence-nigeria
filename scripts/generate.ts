// Writes the *.gen.ts files, which list the pages, the islands, assistant intents, published files
// and data extractors.
import { root } from './lib/bundle.ts';
import { writeIndexes } from './lib/indexes.ts';

try {
  await writeIndexes(root);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
