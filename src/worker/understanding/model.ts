// CPU inference for the two-layer masked-language Transformer exported by train.py.
// The vocabulary is deliberately independent of the evidence. Only a task label
// can leave this module. No token generation, external request or question cache.
import { config, encodedWeights } from './weights.ts';

export type Task = (typeof config.labels)[number];
export interface Prediction {
  task: Task;
  probability: number;
  margin: number;
}
const vocabulary = new Map<string, number>(config.vocab.map((s, i) => [s, i]));
const D = config.width,
  H = config.heads,
  W = D / H;
type Vector = Float32Array;

function load() {
  const packed = atob(encodedWeights);
  let offset = 0,
    index = 0;
  const take = (count: number) => {
    const scale = config.scales[index++]!;
    const x = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const z = packed.charCodeAt(offset++);
      x[i] = (z < 128 ? z : z - 256) * scale;
    }
    return x;
  };
  function norm() {
    const gamma = take(D),
      beta = take(D);
    return (x: Vector) => {
      let mean = 0,
        variance = 0;
      for (let i = 0; i < D; i++) mean += x[i]!;
      mean /= D;
      for (let i = 0; i < D; i++) variance += (x[i]! - mean) ** 2;
      const scale = 1 / Math.sqrt(variance / D + 1e-5);
      const y = new Float32Array(D);
      for (let i = 0; i < D; i++) y[i] = (x[i]! - mean) * scale * gamma[i]! + beta[i]!;
      return y;
    };
  }
  function linear(input: number, output: number) {
    const m = take(input * output),
      b = take(output);
    return (x: Vector, residual?: Vector) => {
      const y = new Float32Array(output);
      for (let r = 0, k = 0; r < output; r++) {
        let sum = b[r]!;
        for (let c = 0; c < input; c++) sum += m[k++]! * x[c]!;
        y[r] = sum + (residual?.[r] ?? 0);
      }
      return y;
    };
  }
  const tokens = take(vocabulary.size * D),
    positions = take(config.limit * D);
  const layers = Array.from({ length: config.layers }, () => {
    const n1 = norm(),
      n2 = norm(),
      qkv = linear(D, 3 * D),
      out = linear(D, D);
    const up = linear(D, 2 * D),
      down = linear(2 * D, D);
    return (x: Vector[]) => {
      const triples = x.map((v) => qkv(n1(v)));
      const scores = new Float32Array(x.length);
      return x.map((v, i) => {
        const combined = new Float32Array(D);
        for (let h = 0; h < H; h++) {
          const start = h * W,
            end = start + W;
          let peak = -Infinity;
          for (let j = 0; j < x.length; j++) {
            let dot = 0;
            for (let k = start; k < end; k++) dot += triples[i]![k]! * triples[j]![D + k]!;
            const score = dot / Math.sqrt(W);
            scores[j] = score;
            peak = Math.max(peak, score);
          }
          let sum = 0;
          for (let j = 0; j < x.length; j++) sum += scores[j] = Math.exp(scores[j]! - peak);
          for (let k = start; k < end; k++) {
            let val = 0;
            for (let j = 0; j < x.length; j++) val += scores[j]! * triples[j]![2 * D + k]!;
            combined[k] = val / sum;
          }
        }
        const y = out(combined, v),
          a = up(n2(y));
        for (let j = 0; j < a.length; j++) if (a[j]! < 0) a[j] = 0;
        return down(a, y);
      });
    };
  });
  const n = norm(),
    head = linear(D, config.labels.length);
  if (offset !== packed.length || offset !== config.parameters || index !== config.scales.length)
    throw new Error('Incompatible language model weights');
  return (ids: number[]): Prediction => {
    let x = ids.map((id, i) => {
      const v = new Float32Array(D);
      for (let j = 0; j < D; j++) v[j] = tokens[id * D + j]! + positions[i * D + j]!;
      return v;
    });
    for (const layer of layers) x = layer(x);
    const logits = head(n(x[0]!));
    const top = Math.max(...logits),
      best = logits.indexOf(top);
    let norm = 0,
      next = 0;
    for (let i = 0; i < logits.length; i++) {
      const value = Math.exp(logits[i]! - top);
      norm += value;
      if (i !== best) next = Math.max(next, value);
    }
    return { task: config.labels[best]!, probability: 1 / norm, margin: (1 - next) / norm };
  };
}
let classify: ReturnType<typeof load> | undefined;
export function predict(text: string): Prediction | undefined {
  const words = text.trim().split(/ +/);
  if (!text || words.length >= config.limit) return;
  const ids = words.map((w) => vocabulary.get(w) ?? 2);
  if (ids.filter((i) => i === 2).length > Math.max(3, ids.length * 0.45)) return;
  classify ??= load();
  return classify([1, ...ids]);
}
