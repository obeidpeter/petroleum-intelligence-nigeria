// The script of every page. It stays small: whatever a single page needs is an island.
import { startIslands } from './islands.ts';
import parts from './parts/index.gen.ts';

for (const start of Object.values<() => void>(parts)) {
  try {
    start();
  } catch (error) {
    // One part that fails does not stop the others.
    console.error(error);
  }
}
startIslands(document);
// From here on the page follows the reader. first-paint.ts looks for this.
document.documentElement.dataset['script'] = 'runs';
