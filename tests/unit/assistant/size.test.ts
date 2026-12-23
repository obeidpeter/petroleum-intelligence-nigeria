import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = fileURLToPath(new URL('../../../', import.meta.url));

/** The new assistant without its data, with the same settings as the worker or fully minified. */
async function bundle(minifyIdentifiers: boolean) {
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
    minifySyntax: true,
    minifyWhitespace: true,
    minifyIdentifiers,
  });
  return {
    bytes: outputFiles[0]?.contents.length ?? 0,
    inputs: metafile.inputs,
    parts: Object.values(metafile.outputs)[0]?.inputs ?? {},
  };
}

test('the assistant needs nothing but itself and src/shared', async () => {
  const { inputs } = await bundle(false);
  const isOwn = (path: string) =>
    /^src\/(assistant|shared)\//.test(path) && !/\/legacy\//.test(path);
  const strays = Object.entries(inputs).flatMap(([path, { imports }]) =>
    imports
      .filter((item) => isOwn(path) && !isOwn(item.path))
      .map((item) => `${path} imports ${item.path}`),
  );
  assert.deepEqual(strays, []);
  assert.deepEqual(
    Object.keys(inputs).filter((path) => !isOwn(path)),
    [],
  );
});

/**
 * For a folder that is not listed here, in the form the worker has. That is about 3.5 KB fully
 * minified, and all modules together have to fit into what the last test leaves them.
 */
const ownBudget = 5_000;
const budgets: Record<string, number> = { 'taggers/measures': 13_000, 'intents/figure': 6_500 };

test('no module takes the space of another one', async () => {
  const { parts } = await bundle(false);
  const sizes = new Map<string, number>();
  for (const [path, { bytesInOutput }] of Object.entries(parts)) {
    const name = /^src\/assistant\/((?:intents|taggers)\/[^/]+)\//.exec(path)?.[1];
    if (name) sizes.set(name, (sizes.get(name) ?? 0) + bytesInOutput);
  }
  assert.ok(sizes.size > 5);
  const large = [...sizes].filter(([name, bytes]) => bytes > (budgets[name] ?? ownBudget));
  assert.deepEqual(large, [], 'bytes of each module that is too large');
});

test('the whole assistant takes at most 120 KB when it is minified', async () => {
  const { bytes } = await bundle(true);
  assert.ok(bytes > 10_000 && bytes <= 120_000, `${bytes} bytes`);
});
