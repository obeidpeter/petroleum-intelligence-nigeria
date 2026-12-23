import { parseArgs } from 'node:util';
import { loadData } from '../../src/data/load.ts';
import {
  checkReleases,
  formatReleases,
  hasConnection,
  type ReleasePolicy,
} from './check-releases.ts';
import { requireCertificateChecks } from './http.ts';

export interface CommandResult {
  /** 0 whatever was found, 2 without a check. */
  exitCode: 0 | 2;
  output?: string;
  error?: string;
}

const usage = 'Usage: npm run check:releases -- [--json]';
const noConnection =
  'No site gave any answer, so this computer seems to have no connection to the web. ' +
  'Behind a proxy, set NODE_USE_ENV_PROXY=1 and try again.';

/** The whole command `npm run check:releases`, for the data in a folder. It writes no file. */
export async function runReleaseCheck(
  args: string[],
  folder: string,
  policy: ReleasePolicy,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CommandResult> {
  try {
    const { json } = readOptions(args);
    requireCertificateChecks(env);
    const checkedOn = new Date().toISOString().slice(0, 10);
    const result = await checkReleases(await loadData(folder), policy);
    const connected = hasConnection(result);
    const output = json
      ? JSON.stringify({ checkedOn, connected, ...result }, null, 2)
      : formatReleases(result);
    if (!connected) return { exitCode: 2, output, error: noConnection };
    return { exitCode: 0, output };
  } catch (error) {
    return { exitCode: 2, error: (error as Error).message };
  }
}

function readOptions(args: string[]) {
  try {
    return parseArgs({ args, options: { json: { type: 'boolean' } } }).values;
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${usage}`, { cause: error });
  }
}
