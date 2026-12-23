import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

/** The new assistant without its data, built the way the worker is built. */
async function assistantBundle() {
  const { outputFiles, metafile } = await esbuild.build({
    entryPoints: [fileURLToPath(new URL('../../../src/assistant/index.ts', import.meta.url))],
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    target: 'es2022',
    charset: 'utf8',
    platform: 'neutral',
    minifySyntax: true,
    minifyWhitespace: true,
  });
  return { bytes: outputFiles[0]?.contents.length ?? 0, inputs: Object.keys(metafile.inputs) };
}

test('the assistant adds at most 120 KB to the worker and needs nothing but itself', async () => {
  const { bytes, inputs } = await assistantBundle();
  assert.ok(bytes > 10_000 && bytes <= 120_000, `${bytes} bytes`);
  assert.deepEqual(
    inputs.filter((path) => !/src\/(assistant|shared)\//.test(path) || path.includes('/legacy/')),
    [],
  );
});
