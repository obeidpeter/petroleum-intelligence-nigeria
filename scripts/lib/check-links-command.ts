import { parseArgs } from 'node:util';
import { readDataFiles } from '../../src/data/load.ts';
import { validate } from '../../src/data/validate.ts';
import {
  checkLinks,
  collectAddresses,
  formatResults,
  hasConnection,
  isOfRelease,
  newlyDead,
  recordResults,
} from './check-links.ts';
import { requireCertificateChecks } from './http.ts';
import type { VisitPolicy } from './visitor.ts';

export interface CommandResult {
  /** 1 only when the link of a source worked at the last check and is dead now, 2 without a check. */
  exitCode: 0 | 1 | 2;
  output?: string;
  error?: string;
}

const usage = 'Usage: npm run check:links -- [--json] [--write] [--skip-releases]';
const noConnection =
  'Most sites gave no answer at all, so this computer seems to have no connection to the web. ' +
  'Nothing was recorded. Behind a proxy, set NODE_USE_ENV_PROXY=1 and try again.';

/** The whole command `npm run check:links`, for the data in a folder. */
export async function runLinkCheck(
  args: string[],
  folder: string,
  policy: VisitPolicy,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CommandResult> {
  try {
    const { json, write, 'skip-releases': skipReleases } = readOptions(args);
    requireCertificateChecks(env);
    const files = await readDataFiles(folder);
    validate(files);
    const checkedOn = new Date().toISOString().slice(0, 10);
    const addresses = collectAddresses(files);
    const wanted = skipReleases ? addresses.filter((item) => !isOfRelease(item)) : addresses;
    const results = await checkLinks(wanted, policy);
    const connected = hasConnection(results);
    const dead = connected ? newlyDead(files, results) : [];
    const written = connected && write ? await recordResults(folder, results, checkedOn) : [];

    const lines = [formatResults(results)];
    if (dead.length) lines.push(`Worked at the last check and dead now: ${dead.join(', ')}.`);
    if (connected && write) lines.push(`Updated ${written.length} files in data/sources/.`);
    const output = json
      ? JSON.stringify({ checkedOn, connected, newlyDead: dead, written, results }, null, 2)
      : lines.join('\n\n');
    if (!connected) return { exitCode: 2, output, error: noConnection };
    return { exitCode: dead.length ? 1 : 0, output };
  } catch (error) {
    return { exitCode: 2, error: (error as Error).message };
  }
}

function readOptions(args: string[]) {
  const options = {
    json: { type: 'boolean' },
    write: { type: 'boolean' },
    /** Leaves the files to `npm run check:releases`. */
    'skip-releases': { type: 'boolean' },
  } as const;
  try {
    return parseArgs({ args, options }).values;
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${usage}`, { cause: error });
  }
}
