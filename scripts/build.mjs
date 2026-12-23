import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';

const root = new URL('../', import.meta.url);
// Remove the old output first, so a failed build leaves nothing for the tests to pass against.
await rm(new URL('dist/', root), { recursive: true, force: true });
const read = (path) => readFile(new URL(path, root));
const json = async (path) => JSON.parse(await read(path));
const manifest = await json('.openai/hosting.json');
const rows = await json('data/series.json');
const sources = await json('data/sources.json');
const founders = await json('data/founders.json');
const gis = await json('data/gis.json');
const boundaries = await json('data/nga-adm1-pilot.geojson');
const validate = (value, label) => {
  if (!value) throw new Error('Invalid pilot input: ' + label);
};
validate(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rows.checkedOn), 'verified date');
for (const [id, metric] of Object.entries(rows.metrics)) {
  validate(
    sources[metric.source] && metric.unit && metric.geography === 'Nigeria',
    id + ' source, unit or geography',
  );
  const seen = new Set();
  for (const row of metric.rows) {
    validate(/^20\d\d-(0[1-9]|1[0-2])$/.test(row.period) && !seen.has(row.period), id + ' period');
    seen.add(row.period);
    validate(
      ['reported', 'provisional', 'revised', 'missing'].includes(row.status),
      id + ' status',
    );
    validate(
      row.status === 'missing' ? row.value === null : Number.isFinite(row.value) && row.value >= 0,
      id + ' value',
    );
    validate(!row.source || sources[row.source], id + ' row source');
  }
  validate(
    metric.rows.every((row, index) => index === 0 || row.period > metric.rows[index - 1].period),
    id + ' order',
  );
}
for (const total of rows.metrics.combined.rows) {
  const crude = rows.metrics.crude.rows.find((row) => row.period === total.period)?.value;
  if (total.value !== null && crude != null)
    validate(total.value >= crude, 'combined oil smaller than crude for ' + total.period);
}
for (const domestic of rows.metrics.domestic.rows) {
  const gas = rows.metrics.gas.rows.find((row) => row.period === domestic.period)?.value;
  if (domestic.value !== null && gas != null)
    validate(gas >= domestic.value, 'domestic gas sales exceed production for ' + domestic.period);
}
validate(boundaries.features.length === gis.boundary.unitCount, 'ADM1 count');
validate(
  gis.assets.every(
    (asset) =>
      gis.layers.some((layer) => layer.id === asset.layer) && /^https:\/\//.test(asset.url),
  ),
  'asset layers and sources',
);
validate(
  founders.routes.length === 3 &&
    founders.routes.every((route) => route.source_ids.every((id) => founders.sources[id])),
  'founder sources',
);
const dataset = { ...rows, sources, founders, gis };
const staticEntries = [
  ['/', 'public/index.html', 'text/html; charset=UTF-8'],
  ['/style.css', 'public/style.css', 'text/css; charset=UTF-8'],
  ['/app.js', 'public/app.js', 'text/javascript; charset=UTF-8'],
];
const assets = Object.fromEntries(
  await Promise.all(
    staticEntries.map(async ([url, path, type]) => [
      url,
      { type, base64: (await read(path)).toString('base64') },
    ]),
  ),
);
assets['/data/nigeria-adm1.geojson'] = {
  type: 'application/geo+json; charset=UTF-8',
  base64: Buffer.from(JSON.stringify(boundaries)).toString('base64'),
};
const source = [
  'const DATA = ' + JSON.stringify(dataset) + ';',
  'const STATIC = ' + JSON.stringify(assets) + ';',
  (await read('worker/logic.mjs')).toString(),
  (await read('worker/server.mjs')).toString(),
].join('\n');
await mkdir(new URL('dist/server/', root), { recursive: true });
await mkdir(new URL('dist/.openai/', root), { recursive: true });
await writeFile(new URL('dist/server/index.js', root), source);
await writeFile(new URL('dist/.openai/hosting.json', root), JSON.stringify(manifest, null, 2));
console.log(
  'Built',
  Buffer.byteLength(source),
  'bytes; validated',
  Object.keys(rows.metrics).length,
  'series and',
  gis.assets.length,
  'map records',
);
