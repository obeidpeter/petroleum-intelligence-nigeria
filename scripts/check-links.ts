// Visits every address in data/ and reports which still work. docs/operations.md explains it.
// Ends with 1 only when the link of a source worked at the last check and is dead now.
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readDataFiles } from '../src/data/load.ts';
import { DataError, validate } from '../src/data/validate.ts';
import { linkPolicy } from './check-links.config.ts';
import { root } from './lib/bundle.ts';
import {
  checkLinks,
  collectAddresses,
  formatResults,
  newlyDead,
  recordResults,
} from './lib/check-links.ts';
import { requireCertificateChecks } from './lib/http.ts';

const folder = join(root, 'data');
const { json, write } = readOptions();

try {
  requireCertificateChecks();
  const files = await readDataFiles(folder);
  validate(files);
  const checkedOn = new Date().toISOString().slice(0, 10);
  const results = await checkLinks(collectAddresses(files), linkPolicy);
  const dead = newlyDead(files, results);
  const written = write ? await recordResults(folder, results, checkedOn) : [];

  if (json) console.log(JSON.stringify({ checkedOn, newlyDead: dead, written, results }, null, 2));
  else {
    console.log(formatResults(results));
    if (dead.length) console.log(`\nWorked at the last check and dead now: ${dead.join(', ')}.`);
    if (write) console.log(`\nUpdated ${written.length} files in data/sources/.`);
  }
  if (dead.length) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof DataError ? error.message : error);
  process.exitCode = 2;
}

function readOptions() {
  try {
    const options = { json: { type: 'boolean' }, write: { type: 'boolean' } } as const;
    return parseArgs({ options }).values;
  } catch (error) {
    console.error(`${(error as Error).message}\nUsage: npm run check:links -- [--json] [--write]`);
    return process.exit(2);
  }
}
