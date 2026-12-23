// Makes data/geo/ground.json, the ground of the map. Needed only when the publisher's file of the
// states or Natural Earth has changed.
//
//   npm run ground -- <the publisher's file of the states>
//
// data/geo/boundary.json has its address in "sourceDownload". Natural Earth comes with the package
// world-atlas, so the command asks no web site.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { Boundary, Ground, State } from '../src/data/schema.ts';
import { root } from './lib/bundle.ts';
import { makeGround, type StateShapes, type WorldAtlas } from './lib/ground.ts';
import { toJsonFile } from './lib/json.ts';

const [path, ...others] = process.argv.slice(2);
if (!path || others.length) {
  console.error("Usage: npm run ground -- <the publisher's file of the states>");
  process.exit(2);
}

const sha256 = (content: string) => createHash('sha256').update(content).digest('hex');
const readJson = async <T>(file: string) =>
  JSON.parse(await readFile(join(root, file), 'utf8')) as T;

const states = await readJson<State[]>('data/states.json');
const boundary = await readJson<Boundary>('data/geo/boundary.json');
const { version } = await readJson<{ version: string }>('node_modules/world-atlas/package.json');
// npm starts scripts in the project folder and keeps the folder it was called from here.
const shapes = await readFile(resolve(process.env['INIT_CWD'] ?? '.', path), 'utf8');
const world = await readFile(join(root, 'node_modules/world-atlas/countries-10m.json'), 'utf8');

const ground: Ground = {
  credit: `State borders: ${boundary.publisher}, ${boundary.license}, simplified. Other coasts and borders: Natural Earth.`,
  madeFrom: [
    {
      source: boundary.source,
      file: basename(boundary.sourceDownload),
      sha256: sha256(shapes),
      use: 'The borders of the states and the coast of the country, simplified to 0.0025 degrees.',
    },
    {
      source: 'natural-earth',
      file: `world-atlas ${version}, countries-10m.json`,
      sha256: sha256(world),
      use: 'The other countries and their coasts, simplified to 0.005 degrees near the country and 0.05 degrees further away.',
    },
  ],
  ...makeGround({
    shapes: JSON.parse(shapes) as StateShapes,
    world: JSON.parse(world) as WorldAtlas,
    idOf(code) {
      const state = states.find((item) => item.code === code);
      if (!state) throw new Error(`data/states.json has no state with the code ${code}`);
      return state.id;
    },
  }),
};
const file = 'data/geo/ground.json';
const text = await toJsonFile(ground, join(root, file));
await writeFile(join(root, file), text);
console.log(
  `${file}: ${ground.states.length} states, ${text.length.toLocaleString('en-US')} bytes`,
);
