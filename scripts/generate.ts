// Writes the *.gen.ts files: lists of the pages, the islands, assistant intents, published files and
// data extractors, the packed list of ordinary words, and the examples of the language model.
import { root } from './lib/bundle.ts';
import { writeExamples } from './lib/examples.ts';
import { writeIndexes } from './lib/indexes.ts';
import { writeWords } from './lib/words.ts';

try {
  await writeIndexes(root);
  await writeWords(root);
  await writeExamples(root);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
