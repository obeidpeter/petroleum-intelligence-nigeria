import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { loadData } from '../../../src/data/load.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { publishFiles } from '../../../src/data/publish/publish.ts';
import { inflateBase64, inflateRaw } from '../../../src/worker/inflate.ts';

test('inflateRaw decodes empty, stored, fixed Huffman and dynamic Huffman streams', () => {
  const cases: { name: string; payload: Buffer; level: number }[] = [
    { name: 'empty', payload: Buffer.alloc(0), level: 9 },
    { name: 'stored block', payload: Buffer.from('stored block with ₦ and UTF-8'), level: 0 },
    { name: 'short fixed Huffman', payload: Buffer.from('hello world'), level: 9 },
    { name: 'overlapping LZ77 run', payload: Buffer.from('ab'.repeat(50_000)), level: 9 },
    {
      name: 'all 256 byte values repeated',
      payload: Buffer.from(Array.from({ length: 4096 }, (_, i) => i & 255)),
      level: 9,
    },
    {
      name: 'BOM, naira sign and JSON punctuation',
      payload: Buffer.from(
        '\uFEFF' + JSON.stringify({ note: '₦100,000 per year — “quoted”' }).repeat(300),
      ),
      level: 9,
    },
  ];
  for (const { name, payload, level } of cases) {
    const compressed = deflateRawSync(payload, { level });
    assert.deepEqual(inflateRaw(compressed, payload.length), new Uint8Array(payload), name);
    assert.deepEqual(
      inflateBase64(compressed.toString('base64'), payload.length),
      new Uint8Array(payload),
      `${name} (base64)`,
    );
  }
});

test('inflateRaw round-trips every published file bit for bit', async () => {
  const data = siteData(await loadData('data'));
  const published = publishFiles(data);
  assert.ok(published.size > 100);
  for (const [path, content] of published) {
    const original = Buffer.from(content);
    const encoded = deflateRawSync(original, { level: 9 }).toString('base64');
    assert.deepEqual(inflateBase64(encoded, original.length), new Uint8Array(original), path);
  }
});

test('inflateRaw rejects truncated, corrupt and mismatched streams', () => {
  const original = Buffer.from('petroleum intelligence nigeria '.repeat(50));
  const compressed = deflateRawSync(original, { level: 9 });
  assert.throws(() => inflateRaw(compressed, original.length + 1), /length mismatch/);
  assert.throws(() => inflateRaw(compressed, original.length - 1), /overflow|bounds/);
  assert.throws(() => inflateRaw(compressed.subarray(0, 5), original.length), /Unexpected end/);
  // BTYPE = 3 (reserved invalid block type): bits 0b111 => 0x07
  assert.throws(() => inflateRaw(new Uint8Array([0x07]), 1), /Invalid DEFLATE block type/);
  // Stored block with bad NLEN complement
  assert.throws(
    () => inflateRaw(new Uint8Array([0x01, 0x03, 0x00, 0x00, 0x00, 1, 2, 3]), 3),
    /Corrupt stored DEFLATE block/,
  );
});
