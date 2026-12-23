// Reads the files in a ZIP archive, which is what a workbook is. Everything stays in memory.
import { crc32, inflateRawSync } from 'node:zlib';

/** More than any workbook of a publisher needs. It stops an archive that unpacks without end. */
const largestFile = 100 * 1024 * 1024;

const signatures = { local: 0x04034b50, central: 0x02014b50, end: 0x06054b50 };

/** Returns a function that unpacks one file by its path, or gives undefined when there is none. */
export function openZip(archive: Buffer): (path: string) => Buffer | undefined {
  const entries = new Map<string, () => Buffer>();
  // The list of files is at the end, before a comment of at most 65,535 bytes.
  const end = archive.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  if (end < 0 || end + 22 > archive.length) throw new Error('is not a ZIP archive, or is cut off');
  const count = archive.readUInt16LE(end + 10);
  let at = archive.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error('is in the ZIP64 format');

  for (let index = 0; index < count; index++) {
    expectSignature(archive, at, signatures.central);
    const flags = archive.readUInt16LE(at + 8);
    const method = archive.readUInt16LE(at + 10);
    const checksum = archive.readUInt32LE(at + 16);
    const packed = archive.readUInt32LE(at + 20);
    const size = archive.readUInt32LE(at + 24);
    const nameEnd = at + 46 + archive.readUInt16LE(at + 28);
    const local = archive.readUInt32LE(at + 42);
    const path = archive.toString('utf8', at + 46, nameEnd);
    at = nameEnd + archive.readUInt16LE(at + 30) + archive.readUInt16LE(at + 32);

    entries.set(path, () => {
      if (flags & 1) throw new Error('is protected with a password');
      if (size > largestFile) throw new Error(`holds a file of ${size} bytes, which is too large`);
      expectSignature(archive, local, signatures.local);
      const start =
        local + 30 + archive.readUInt16LE(local + 26) + archive.readUInt16LE(local + 28);
      const content = archive.subarray(start, start + packed);
      const unpacked =
        method === 0
          ? content
          : method === 8
            ? inflateRawSync(content, { maxOutputLength: largestFile })
            : undefined;
      if (!unpacked) throw new Error(`holds ${path} in an unknown packing (${method})`);
      if (unpacked.length !== size || crc32(unpacked) !== checksum)
        throw new Error(`is damaged: ${path} does not match its checksum`);
      return unpacked;
    });
  }
  return (path) => entries.get(path)?.();
}

function expectSignature(archive: Buffer, at: number, signature: number) {
  if (at + 30 > archive.length || archive.readUInt32LE(at) !== signature)
    throw new Error('is not a ZIP archive, or is cut off');
}
