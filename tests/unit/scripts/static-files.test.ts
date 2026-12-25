import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { contentTypes, FileCollection } from '../../../scripts/lib/static-files.ts';
import { publishedTypes } from '../../../src/data/publish/publish.ts';
import type { StaticFiles } from '../../../src/worker/static-files.ts';

import { makeWorker } from '../../fixtures/worker.ts';

const load = async (files: FileCollection) => {
  const module = 'data:text/javascript;base64,' + Buffer.from(files.toModule()).toString('base64');
  return ((await import(module)) as { default: StaticFiles }).default;
};
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

test('text stays text and binary content keeps every byte', async () => {
  const text = Buffer.from('<p>"₦" \\ ` ${x} \u2028</p>');
  const binary = Buffer.from(Array.from({ length: 256 }, (_, byte) => byte));
  const files = new FileCollection();
  files.add('/', text, { name: 'index.html' });
  files.add('/app-ABCD2345.js', text, { hashedPath: true });
  files.add('/icon.png', binary);
  assert.deepEqual(await load(files), {
    '/': {
      type: 'text/html; charset=UTF-8',
      hash: sha256(text),
      size: text.length,
      body: text.toString('utf8'),
    },
    '/app-ABCD2345.js': {
      type: 'text/javascript; charset=UTF-8',
      hash: sha256(text),
      size: text.length,
      body: text.toString('utf8'),
      hashedPath: true,
    },
    '/icon.png': {
      type: 'image/png',
      hash: sha256(binary),
      size: 256,
      body: new Uint8Array(binary),
    },
  });
});

test('large compressible files are deflated in the bundle and served unchanged', async () => {
  const csv = Buffer.from(
    '\uFEFFperiod,value,note\n' + '2026-11,1687.71,"₦ reported"\n'.repeat(80),
  );
  const files = new FileCollection();
  files.add('/data/v1/sample.csv', csv);
  const loaded = await load(files);
  const entry = loaded['/data/v1/sample.csv'];
  assert.ok(entry);
  assert.equal(entry.deflated, true);
  assert.equal(entry.size, csv.length);
  assert.equal(entry.hash, sha256(csv));
  assert.ok(typeof entry.body === 'string' && entry.body.length < csv.length);

  const worker = makeWorker({ files: loaded });
  const get = await worker.fetch(new Request('https://site.example/data/v1/sample.csv'));
  assert.equal(get.status, 200);
  assert.equal(get.headers.get('etag'), `"${sha256(csv)}"`);
  assert.equal(get.headers.get('content-type'), 'text/csv; charset=UTF-8');
  assert.deepEqual(Buffer.from(await get.arrayBuffer()), csv);

  const head = await worker.fetch(
    new Request('https://site.example/data/v1/sample.csv', { method: 'HEAD' }),
  );
  assert.equal(head.status, 200);
  assert.deepEqual([...head.headers], [...get.headers]);
  assert.equal(await head.text(), '');

  const notModified = await worker.fetch(
    new Request('https://site.example/data/v1/sample.csv', {
      headers: { 'if-none-match': `"${sha256(csv)}"` },
    }),
  );
  assert.equal(notModified.status, 304);
});

test('a folder is added at the same paths, and an absent folder is empty', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'static-files-'));
  t.after(() => rm(folder, { recursive: true }));
  await mkdir(join(folder, 'images'));
  await writeFile(join(folder, 'robots.txt'), 'User-agent: *\n');
  // Looks like a name with a hash, but nothing says that its content stays the same.
  await writeFile(join(folder, 'images/logo-20261223.svg'), '<svg/>');
  const files = new FileCollection();
  await files.addFolder(folder);
  await files.addFolder(join(folder, 'absent'));
  const loaded = await load(files);
  assert.deepEqual(Object.keys(loaded).toSorted(), ['/images/logo-20261223.svg', '/robots.txt']);
  for (const file of Object.values(loaded)) assert.equal(file.hashedPath, undefined);
});

test('every type of file that a publication may make can be served as text', () => {
  for (const type of publishedTypes) assert.match(contentTypes[`.${type}`] ?? '', /charset=/, type);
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
