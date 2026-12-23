// Measures every pair of colours that the site puts together, in each theme and on paper, and how
// far apart the colours of the map and of the chart lines are, also for colour-blind readers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';

type Colours = Readonly<Record<string, string>>;
type Three = readonly [number, number, number];

const css = (await readFile(join(root, 'src/web/styles/tokens.css'), 'utf8')).replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

/** The colours in the first block after a text of the file. */
function coloursAfter(start: string): Colours {
  const from = css.indexOf(start);
  assert.notEqual(from, -1, `tokens.css has no ${start}`);
  const block = css.slice(css.indexOf('{', from + start.length - 1) + 1);
  const colours = block.slice(0, block.indexOf('}')).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi);
  return Object.fromEntries([...colours].map(([, name = '', colour = '']) => [name, colour]));
}

const light = coloursAfter(':root {');
const picked = coloursAfter(":root[data-theme='dark'] {");
const fromSystem = coloursAfter(":root:not([data-theme='light']) {");
const print = coloursAfter(
  "@media print {\n  :root,\n  :root[data-theme='dark'],\n  :root:not([data-theme='light']) {",
);
const themes: Record<string, Colours> = {
  light,
  dark: { ...light, ...picked },
  paper: { ...light, ...print },
};

const groups = ['production', 'gas', 'pipelines', 'fuels', 'power'];
const lines = [1, 2, 3, 4, 5, 6].map((number) => `line-${number}`);
const sea = ['sea-50', 'sea-100', 'sea-200', 'sea-far'];

/** What stands on what, and the least contrast that it needs. */
const pairs: { front: readonly string[]; back: readonly string[]; least: number; use: string }[] = [
  { front: ['ink'], back: ['paper', 'wash', 'here-wash'], least: 7, use: 'text' },
  { front: ['ink-2'], back: ['paper', 'wash', 'here-wash'], least: 4.5, use: 'second text' },
  { front: ['paper'], back: ['ink'], least: 7, use: 'the main button, the skip link' },
  { front: ['paper'], back: ['ink-2'], least: 4.5, use: 'the main button under the pointer' },
  { front: ['edge'], back: ['paper', 'wash'], least: 3, use: 'the edge of a control' },
  { front: ['here'], back: ['paper', 'wash', 'here-wash'], least: 3, use: 'what is chosen' },
  { front: ['here'], back: ['land', 'sea-50'], least: 3, use: 'the chosen state' },
  { front: ['ink'], back: ['land', 'beyond', ...sea], least: 7, use: 'names on the map' },
  { front: ['ink-2'], back: ['land', 'beyond', ...sea], least: 4.5, use: 'waters and countries' },
  { front: lines, back: ['paper'], least: 3, use: 'a line of a chart' },
  {
    front: groups,
    back: ['paper', 'wash', 'here-wash', 'land', 'beyond', ...sea],
    least: 3,
    use: 'a mark of the map',
  },
];

for (const [theme, colours] of Object.entries(themes))
  test(`every pair of colours has enough contrast: ${theme}`, () => {
    for (const { front, back, least, use } of pairs)
      for (const [a, b] of front.flatMap((name) => back.map((other) => [name, other] as const))) {
        const contrast = ratio(colourOf(colours, a), colourOf(colours, b));
        assert.ok(contrast >= least, `${a} on ${b}, ${use}: ${contrast.toFixed(2)} of ${least}`);
      }
  });

test('dark has the same colours, whether the system or the reader picks it', () => {
  assert.deepEqual(fromSystem, picked);
  // Each colour of the light theme has its own in the dark one.
  assert.deepEqual(Object.keys(picked).sort(), Object.keys(light).sort());
  assert.deepEqual(Object.keys(print).sort(), Object.keys(light).sort());
});

/**
 * How colours look with the most common kinds of colour blindness: Machado, Oliveira and Fernandes
 * 2009, at full strength. The numbers are the least distance in OKLab, times 100.
 */
const eyes: Record<string, { least: number; matrix: readonly [Three, Three, Three] }> = {
  'full colour vision': {
    least: 15,
    matrix: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
  },
  protanopia: {
    least: 8,
    matrix: [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998],
    ],
  },
  deuteranopia: {
    least: 8,
    matrix: [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881],
    ],
  },
};

for (const [theme, colours] of Object.entries(themes))
  test(`the colours of the data can be told apart: ${theme}`, () => {
    for (const [eye, { least, matrix }] of Object.entries(eyes))
      for (const set of [[...groups, 'here'], lines])
        for (const [index, a] of set.entries())
          for (const b of set.slice(index + 1)) {
            const [first, second] = [a, b].map((name) => seen(colourOf(colours, name), matrix));
            assert.ok(first && second);
            const distance =
              100 * Math.hypot(...first.map((value, axis) => value - (second[axis] ?? NaN)));
            assert.ok(
              distance >= least,
              `${a} and ${b}, ${eye}: ${distance.toFixed(1)} of ${least}`,
            );
          }
  });

function colourOf(colours: Colours, name: string): string {
  const colour = colours[name];
  assert.ok(colour, `tokens.css has no --${name}`);
  return colour;
}

/** Red, green and blue as amounts of light, from 0 to 1. */
function light3(colour: string): Three {
  const channel = (start: number) => {
    const value = parseInt(colour.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

const product = (row: Three, [red, green, blue]: Three) =>
  row[0] * red + row[1] * green + row[2] * blue;

/** The contrast of WCAG 2. */
function ratio(a: string, b: string): number {
  const [x, y] = [a, b].map((colour) => product([0.2126, 0.7152, 0.0722], light3(colour)) + 0.05);
  return Math.max(x ?? NaN, y ?? NaN) / Math.min(x ?? NaN, y ?? NaN);
}

/** A colour in OKLab, as an eye sees it. */
function seen(colour: string, matrix: readonly [Three, Three, Three]): Three {
  const at = light3(colour);
  const visible = (row: Three) => Math.min(1, Math.max(0, product(row, at)));
  const rgb: Three = [visible(matrix[0]), visible(matrix[1]), visible(matrix[2])];
  const cones: Three = [
    Math.cbrt(product([0.4122214708, 0.5363325363, 0.0514459929], rgb)),
    Math.cbrt(product([0.2119034982, 0.6806995451, 0.1073969566], rgb)),
    Math.cbrt(product([0.0883024619, 0.2817188376, 0.6299787005], rgb)),
  ];
  return [
    product([0.2104542553, 0.793617785, -0.0040720468], cones),
    product([1.9779984951, -2.428592205, 0.4505937099], cones),
    product([0.0259040371, 0.7827717662, -0.808675766], cones),
  ];
}
