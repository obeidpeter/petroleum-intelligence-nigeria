import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = fileURLToPath(new URL('../../../', import.meta.url));

/** The new assistant without its data, with the same settings as the worker. */
async function bundle() {
  const { outputFiles, metafile } = await esbuild.build({
    entryPoints: ['src/assistant/index.ts'],
    absWorkingDir: root,
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    target: 'es2022',
    charset: 'utf8',
    platform: 'neutral',
    minify: true,
    keepNames: true,
  });
  return {
    bytes: outputFiles[0]?.contents.length ?? 0,
    inputs: metafile.inputs,
    parts: Object.values(metafile.outputs)[0]?.inputs ?? {},
  };
}

test('the assistant needs nothing but itself and src/shared', async () => {
  const { inputs } = await bundle();
  const isOwn = (path: string) =>
    /^src\/(assistant|shared)\//.test(path) && !/\/legacy\//.test(path);
  const strays = Object.entries(inputs).flatMap(([path, { imports }]) =>
    imports
      // The runtime is what esbuild itself adds to keep the names of functions.
      .filter((item) => isOwn(path) && !isOwn(item.path) && item.path !== '<runtime>')
      .map((item) => `${path} imports ${item.path}`),
  );
  assert.deepEqual(strays, []);
  assert.deepEqual(
    Object.keys(inputs).filter((path) => !isOwn(path)),
    [],
  );
});

/** For a folder that is not listed here. */
const ownBudget = 21_000;
const budgets: Record<string, number> = {
  // 214 names, and the words that stand apart from them.
  'taggers/measures': 21_500,
  'intents/places': 21_500,
  // The guides, the calendar, the licence blocks and the tables. Each has its own way to answer.
  'intents/content': 24_500,
};

test('no module takes the space of another one', async () => {
  const { parts } = await bundle();
  const sizes = new Map<string, number>();
  for (const [path, { bytesInOutput }] of Object.entries(parts)) {
    const name = /^src\/assistant\/((?:intents|taggers)\/[^/]+)\//.exec(path)?.[1];
    if (name) sizes.set(name, (sizes.get(name) ?? 0) + bytesInOutput);
  }
  assert.ok(sizes.size > 5);
  const large = [...sizes].filter(([name, bytes]) => bytes > (budgets[name] ?? ownBudget));
  assert.deepEqual(large, [], 'bytes of each module that is too large');
});

// The aim was 300 KB. The folders of the modules need 395 KB and what they share 210 KB. The limit is
// what is reached, so that the next careless import is seen. docs/assistant.md has more about it.
test('the whole assistant takes at most 610 KB', async () => {
  const { bytes } = await bundle();
  assert.ok(bytes > 10_000 && bytes <= 610_000, `${bytes} bytes`);
});
