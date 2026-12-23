// Builds the site, serves it on this computer only, and rebuilds it when a file in
// src/, data/ or public/ changes. Start it again after a change in scripts/.
// PORT sets the port. DEV_REVIEWER_ID treats every request as that signed-in reviewer.
import { existsSync, readdirSync, watch, type FSWatcher } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, root } from './lib/bundle.ts';
import { createDevServer, type WorkerModule } from './lib/dev-server.ts';

const port = Number(process.env['PORT'] || 3000);
// A folder of its own, so that it never disturbs dist/ or another dev server.
const outDir = join(root, `.cache/dev-${port}`);
const mapsDir = join(outDir, 'maps');

let version = 0;
let timer: NodeJS.Timeout | undefined;

async function start(): Promise<WorkerModule> {
  await build({ outDir, mapsDir });
  // A new address makes Node load a fresh copy, so the worker starts without its old state.
  const url = `${pathToFileURL(join(outDir, 'server/index.js'))}?version=${++version}`;
  return ((await import(url)) as { default: WorkerModule }).default;
}

// Watches each folder by itself. On Linux the recursive option of watch() loses a file once an
// editor or git has replaced it.
let watchers: FSWatcher[] = [];
function watchFolders() {
  const old = watchers;
  watchers = ['src', 'data', 'public', '.openai']
    .map((name) => join(root, name))
    .filter((folder) => existsSync(folder))
    .flatMap((folder) => [
      folder,
      ...readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(entry.parentPath, entry.name)),
    ])
    .map((folder) => watch(folder, scheduleRebuild));
  for (const watcher of old) watcher.close();
}

// Requests wait for the newest build, so nobody tests an old one by mistake.
watchFolders();
let worker = start();
await worker;

function scheduleRebuild() {
  clearTimeout(timer);
  // One save can raise several events.
  timer = setTimeout(() => {
    watchFolders();
    worker = worker.then(start, start);
    worker.then(
      () => console.log('Rebuilt.'),
      (error: Error) => console.error(error.message),
    );
  }, 100);
}

createDevServer({
  worker: () => worker,
  reviewerId: process.env['DEV_REVIEWER_ID'],
  mapsDir,
}).listen(port, '127.0.0.1', () => console.log(`Serving http://localhost:${port}`));
