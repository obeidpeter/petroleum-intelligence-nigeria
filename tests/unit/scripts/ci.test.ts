// The checks on a pull request are the ones that "npm run check" runs on a computer.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path: string) => readFile(new URL(`../../../${path}`, import.meta.url), 'utf8');
const { scripts } = JSON.parse(await read('package.json')) as { scripts: Record<string, string> };

/** The scripts that a script is a list of. */
const partsOf = (name: string) =>
  [...(scripts[name] ?? '').matchAll(/npm (?:run )?([\w:]+)/g)].map(([, part = '']) => part);

test('each part of "npm run check" is a step on a pull request, in the same order', async () => {
  const wanted = partsOf('check').flatMap((name) => (name === 'test' ? partsOf(name) : name));
  assert.ok(wanted.length > 6);
  const steps = [...(await read('.github/workflows/ci.yml')).matchAll(/run: npm run ([\w:]+)/g)];
  assert.deepEqual(
    steps.map(([, name]) => name),
    wanted,
  );
});
