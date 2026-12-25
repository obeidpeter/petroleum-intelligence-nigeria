// Minimal RFC 1951 raw DEFLATE decoder for static files bundled inside the worker.
// Uses only standard typed arrays and atob(), with no Node or DecompressionStream dependency.

const FAST_BITS = 9;
const FAST_MASK = (1 << FAST_BITS) - 1;

interface Tree {
  counts: Uint16Array;
  symbols: Uint16Array;
  fast: Int32Array;
}

const clOrder = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const lenBase = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
  163, 195, 227, 258,
];
const lenExtra = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const distBase = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049,
  3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const distExtra = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];

function reverseBits(code: number, length: number): number {
  let reversed = 0;
  for (let i = 0; i < length; i++) {
    reversed = (reversed << 1) | (code & 1);
    code >>>= 1;
  }
  return reversed;
}

function buildTree(lengths: Uint8Array, start: number, count: number): Tree {
  const counts = new Uint16Array(16);
  for (let i = 0; i < count; i++) {
    const len = lengths[start + i]!;
    if (len > 15) throw new Error('Invalid DEFLATE code length');
    if (len > 0) counts[len] = counts[len]! + 1;
  }
  const offsets = new Uint16Array(16);
  const nextCode = new Uint16Array(16);
  let total = 0;
  let code = 0;
  for (let len = 1; len <= 15; len++) {
    offsets[len] = total;
    total += counts[len]!;
    code = (code + counts[len - 1]!) << 1;
    nextCode[len] = code;
  }
  const symbols = new Uint16Array(total);
  const fast = new Int32Array(1 << FAST_BITS);
  for (let sym = 0; sym < count; sym++) {
    const len = lengths[start + sym]!;
    if (len === 0) continue;
    const pos = offsets[len]!;
    offsets[len] = pos + 1;
    symbols[pos] = sym;
    const canonical = nextCode[len]!;
    nextCode[len] = canonical + 1;
    if (len <= FAST_BITS) {
      const entry = (sym << 4) | len;
      const step = 1 << len;
      for (let slot = reverseBits(canonical, len); slot <= FAST_MASK; slot += step)
        fast[slot] = entry;
    }
  }
  return { counts, symbols, fast };
}

const fixedLitTree = (() => {
  const lens = new Uint8Array(288);
  lens.fill(8, 0, 144);
  lens.fill(9, 144, 256);
  lens.fill(7, 256, 280);
  lens.fill(8, 280, 288);
  return buildTree(lens, 0, 288);
})();

const fixedDistTree = (() => {
  const lens = new Uint8Array(32);
  lens.fill(5);
  return buildTree(lens, 0, 32);
})();

/** Decompresses a raw DEFLATE stream of known uncompressed length. */
export function inflateRaw(input: Uint8Array, expectedLength: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(expectedLength));
  let pos = 0;
  let buf = 0;
  let have = 0;
  let outPos = 0;

  const fill = (need: number) => {
    while (have < need && pos < input.length) {
      buf |= input[pos++]! << have;
      have += 8;
    }
  };

  const bits = (need: number): number => {
    if (need === 0) return 0;
    fill(need);
    if (have < need) throw new Error('Unexpected end of DEFLATE stream');
    const value = buf & ((1 << need) - 1);
    buf >>>= need;
    have -= need;
    return value;
  };

  const decode = (tree: Tree): number => {
    fill(FAST_BITS);
    const fast = tree.fast[buf & FAST_MASK]!;
    if (fast !== 0) {
      const len = fast & 15;
      if (len <= have) {
        buf >>>= len;
        have -= len;
        return fast >>> 4;
      }
    }
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= 15; len++) {
      code |= bits(1);
      const count = tree.counts[len]!;
      if (code - count < first) return tree.symbols[index + (code - first)]!;
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw new Error('Invalid DEFLATE Huffman code');
  };

  let last = 0;
  while (last === 0) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      const drop = have & 7;
      buf >>>= drop;
      have -= drop;
      pos -= have >> 3;
      buf = 0;
      have = 0;
      if (pos + 4 > input.length) throw new Error('Truncated stored DEFLATE block');
      const len = input[pos]! | (input[pos + 1]! << 8);
      const nlen = input[pos + 2]! | (input[pos + 3]! << 8);
      pos += 4;
      if ((len ^ 0xffff) !== nlen) throw new Error('Corrupt stored DEFLATE block length');
      if (pos + len > input.length || outPos + len > expectedLength)
        throw new Error('Stored DEFLATE block exceeds bounds');
      out.set(input.subarray(pos, pos + len), outPos);
      pos += len;
      outPos += len;
    } else if (type === 1 || type === 2) {
      let litTree = fixedLitTree;
      let distTree = fixedDistTree;
      if (type === 2) {
        const hlit = bits(5) + 257;
        const hdist = bits(5) + 1;
        const hclen = bits(4) + 4;
        if (hlit > 286 || hdist > 30) throw new Error('Invalid dynamic DEFLATE header');
        const clLens = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) clLens[clOrder[i]!] = bits(3);
        const clTree = buildTree(clLens, 0, 19);
        const lengths = new Uint8Array(hlit + hdist);
        let idx = 0;
        while (idx < lengths.length) {
          const sym = decode(clTree);
          if (sym < 16) {
            lengths[idx++] = sym;
          } else {
            let repeat: number;
            let value = 0;
            if (sym === 16) {
              if (idx === 0) throw new Error('Invalid DEFLATE repeat code');
              value = lengths[idx - 1]!;
              repeat = 3 + bits(2);
            } else if (sym === 17) {
              repeat = 3 + bits(3);
            } else if (sym === 18) {
              repeat = 11 + bits(7);
            } else {
              throw new Error('Invalid DEFLATE code-length symbol');
            }
            if (idx + repeat > lengths.length) throw new Error('DEFLATE code lengths overflow');
            lengths.fill(value, idx, idx + repeat);
            idx += repeat;
          }
        }
        litTree = buildTree(lengths, 0, hlit);
        distTree = buildTree(lengths, hlit, hdist);
      }
      for (;;) {
        const sym = decode(litTree);
        if (sym < 256) {
          if (outPos >= expectedLength) throw new Error('DEFLATE output overflow');
          out[outPos++] = sym;
        } else if (sym === 256) {
          break;
        } else {
          const lenIdx = sym - 257;
          if (lenIdx >= lenBase.length) throw new Error('Invalid DEFLATE length symbol');
          const length = lenBase[lenIdx]! + bits(lenExtra[lenIdx]!);
          const distSym = decode(distTree);
          if (distSym >= distBase.length) throw new Error('Invalid DEFLATE distance symbol');
          const distance = distBase[distSym]! + bits(distExtra[distSym]!);
          if (distance > outPos || outPos + length > expectedLength)
            throw new Error('DEFLATE back-reference out of bounds');
          for (let i = 0; i < length; i++) out[outPos + i] = out[outPos - distance + i]!;
          outPos += length;
        }
      }
    } else {
      throw new Error('Invalid DEFLATE block type');
    }
  }
  if (outPos !== expectedLength) throw new Error('DEFLATE output length mismatch');
  return out;
}

/** Decodes a base64-encoded raw DEFLATE payload to its original bytes. */
export function inflateBase64(encoded: string, expectedLength: number): Uint8Array<ArrayBuffer> {
  const binary = atob(encoded);
  const input = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) input[i] = binary.charCodeAt(i);
  return inflateRaw(input, expectedLength);
}
