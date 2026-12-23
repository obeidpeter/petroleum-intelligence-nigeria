import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FileCollection } from '../../../scripts/lib/static-files.ts';
import type { StaticFiles } from '../../../src/worker/static-files.ts';

const load = async (files: FileCollection) => {
  const module = 'data:text/javascript;base64,' + Buffer.from(files.toModule()).toString('base64');
  return ((await import(module)) as { default: StaticFiles }).default;
};
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

test('text stays text and binary content keeps every byte', async () => {
  const text = Buffer.from('<p>"₦" \\ ` ${x} \u2028</p>');
  const binary = Buffer.from(Array.from({ length: 256 }, (_, byte) => byte));
  const files = new FileCollection();
  files.add('/', text, 'index.html');
  files.add('/icon.png', binary);
  assert.deepEqual(await load(files), {
    '/': { type: 'text/html; charset=UTF-8', hash: sha256(text), body: text.toString('utf8') },
    '/icon.png': { type: 'image/png', hash: sha256(binary), body: new Uint8Array(binary) },
  });
});

test('a folder is added at the same paths, and an absent folder is empty', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'static-files-'));
  t.after(() => rm(folder, { recursive: true }));
  await mkdir(join(folder, 'images'));
  await writeFile(join(folder, 'robots.txt'), 'User-agent: *\n');
  await writeFile(join(folder, 'images/logo.svg'), '<svg/>');
  const files = new FileCollection();
  await files.addFolder(folder);
  await files.addFolder(join(folder, 'absent'));
  assert.deepEqual(Object.keys(await load(files)).toSorted(), ['/images/logo.svg', '/robots.txt']);
});

test('an unknown extension and a repeated path are refused', () => {
  const files = new FileCollection();
  files.add('/a.txt', Buffer.from('a'));
  assert.throws(
    () => files.add('/a.txt', Buffer.from('b')),
    /Two files would be served at \/a.txt/,
  );
  assert.throws(() => files.add('/a.exe', Buffer.from('a')), /a\.exe: no content type/);
});
