import { join } from 'node:path';
import { DataError } from '../src/data/validate.ts';
import { build, root } from './lib/bundle.ts';

try {
  const { series, assets, sizes } = await build({
    outDir: join(root, 'dist'),
    mapsDir: join(root, '.cache/sourcemaps'),
  });
  console.log(`Checked ${series} series and ${assets} map records.\n`);
  const width = Math.max(...sizes.map(({ name }) => name.length));
  const line = (name: string, bytes: string, gzip: string) =>
    console.log(name.padEnd(width) + bytes.padStart(12) + gzip.padStart(12));
  line('File', 'Bytes', 'Gzipped');
  for (const { name, bytes, gzip } of sizes)
    line(name, bytes.toLocaleString('en-US'), gzip.toLocaleString('en-US'));
} catch (error) {
  // A data or bundling error explains itself. Anything else needs its stack.
  const explained = error instanceof DataError || (error as object).constructor === Error;
  console.error(explained ? (error as Error).message : error);
  console.error('\nBuild failed. Nothing was written to dist/.');
  process.exitCode = 1;
}
