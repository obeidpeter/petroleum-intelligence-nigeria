import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { featureFolders, writeIndexes } from '../../../scripts/lib/indexes.ts';

async function makeRoot(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'indexes-'));
  t.after(() => rm(root, { recursive: true }));
  const add = async (path: string, content = '') => {
    await mkdir(join(root, path, '..'), { recursive: true });
    await writeFile(join(root, path), content);
  };
  return { root, add };
}
const load = async (path: string) =>
  ((await import(pathToFileURL(path).href)) as { default: unknown }).default;

test('folders without features get an empty index', async (t) => {
  const { root } = await makeRoot(t);
  await writeIndexes(root);
  for (const folder of featureFolders)
    assert.deepEqual(await load(join(root, folder, 'index.gen.ts')), {});
});

test('every subfolder is listed under its name, in order', async (t) => {
  const { root, add } = await makeRoot(t);
  await add('src/assistant/intents/state/index.ts', 'export default { title: "State" };');
  await add('src/assistant/intents/2026-round/index.ts', 'export default { title: "Round" };');
  await add('src/assistant/intents/types.ts');
  await writeIndexes(root);
  const intents = await load(join(root, 'src/assistant/intents/index.gen.ts'));
  assert.deepEqual(Object.entries(intents as object), [
    ['2026-round', { title: 'Round' }],
    ['state', { title: 'State' }],
  ]);
  await add('src/web/pages/map/index.tsx');
  await writeIndexes(root);
  assert.match(
    await readFile(join(root, 'src/web/pages/index.gen.ts'), 'utf8'),
    /'\.\/map\/index\.tsx'/,
  );
});

test('an index is written again only when the folders change', async (t) => {
  const { root, add } = await makeRoot(t);
  const file = join(root, 'src/web/pages/index.gen.ts');
  await writeIndexes(root);
  const { mtimeMs } = await stat(file);
  await writeIndexes(root);
  assert.equal((await stat(file)).mtimeMs, mtimeMs);
  await add('src/web/pages/map/index.ts');
  await writeIndexes(root);
  assert.match(await readFile(file, 'utf8'), /'map'/);
});

test('a folder with a bad name or no index file is refused', async (t) => {
  const { root, add } = await makeRoot(t);
  await add('src/web/pages/map/view.ts');
  await assert.rejects(writeIndexes(root), /src\/web\/pages\/map has no index\.ts/);
  await add('src/web/pages/map/index.ts');
  await add('src/web/pages/Fuel Prices/index.ts');
  await assert.rejects(writeIndexes(root), /Fuel Prices: use lower-case words/);
});
