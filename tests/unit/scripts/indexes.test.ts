import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { featureFolders, makeIndexes, writeIndexes } from '../../../scripts/lib/indexes.ts';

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

test('an island is listed under its folder and its part, for the worker and for the browser', async (t) => {
  const { root, add } = await makeRoot(t);
  await add('src/web/pages/explore/index.ts');
  await add('src/web/pages/explore/explorer.island.tsx');
  await add('src/web/pages/explore/parts/year-picker.island.tsx');
  await add('src/web/pages/explore/explorer.tsx');
  await add('src/web/components/find-box/find-box.island.tsx');
  await writeIndexes(root);
  const names = ['find-box/find-box', 'explore/explorer', 'explore/year-picker'];
  const read = (path: string) => readFile(join(root, path), 'utf8');
  const [worker, browser] = [
    await read('src/web/islands.gen.ts'),
    await read('src/web/client/islands.gen.ts'),
  ];
  for (const list of [worker, browser])
    assert.deepEqual(
      [...list.matchAll(/^ {2}'([^']+)': /gm)].map(([, name]) => name),
      names,
    );
  assert.match(worker, /^import item1 from '\.\/pages\/explore\/explorer\.island\.tsx';$/m);
  assert.match(
    browser,
    /'explore\/year-picker': \(\) => import\('\.\.\/pages\/explore\/parts\/year-picker\.island\.tsx'\)/,
  );
  assert.doesNotMatch(browser, /^import/m);
});

test('two islands with one name, or a name that is none, are refused', async (t) => {
  const { root, add } = await makeRoot(t);
  await add('src/web/components/map/view.island.tsx');
  await add('src/web/pages/map/index.ts');
  await add('src/web/pages/map/view.island.tsx');
  await assert.rejects(writeIndexes(root), /are both the island map\/view/);
  await rm(join(root, 'src/web/components'), { recursive: true });
  await writeIndexes(root);
  await add('src/web/pages/map/bigView.island.tsx');
  await assert.rejects(writeIndexes(root), /bigView\.island\.tsx: use lower-case words/);
});

test('every file of the client parts is listed', async (t) => {
  const { root, add } = await makeRoot(t);
  await add('src/web/client/parts/menu.ts', 'export default "menu";');
  await add('src/web/client/parts/copy-buttons.ts', 'export default "copy";');
  await add('src/web/client/parts/notes.md');
  await writeIndexes(root);
  assert.deepEqual(await load(join(root, 'src/web/client/parts/index.gen.ts')), {
    'copy-buttons': 'copy',
    menu: 'menu',
  });
});

test('pages for tests join the lists without a trace on disk', async (t) => {
  const { root, add } = await makeRoot(t);
  await add('src/web/pages/map/index.ts');
  await add('tests/pages/workshop/index.ts');
  await add('tests/pages/workshop/tool.island.tsx');
  await writeIndexes(root);
  const lists = await makeIndexes(root, 'tests/pages');
  assert.match(
    lists.get('src/web/pages/index.gen.ts') ?? '',
    /'\.\.\/\.\.\/\.\.\/tests\/pages\/workshop\/index\.ts'/,
  );
  assert.match(lists.get('src/web/client/islands.gen.ts') ?? '', /'workshop\/tool'/);
  assert.doesNotMatch(await readFile(join(root, 'src/web/pages/index.gen.ts'), 'utf8'), /workshop/);
});
