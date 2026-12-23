import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadData } from '../../src/data/load.ts';
import { date } from '../../src/data/schema.ts';
import { findDue } from './due.ts';
import { formatDue } from './due-report.ts';
import { readGuide } from './guides.ts';
import type { KeepOut } from './visitor.ts';

export interface CommandResult {
  /** 0 also when something is due, 2 when the command could not run. */
  exitCode: 0 | 2;
  output?: string;
  error?: string;
}

const usage = 'Usage: npm run due -- [--today YYYY-MM-DD] [--all] [--json]';

/** The whole command `npm run due`, for the project in a folder. It makes no requests. */
export async function runDue(
  args: string[],
  root: string,
  keepOut: KeepOut[],
): Promise<CommandResult> {
  try {
    const { all, json, today } = readOptions(args);
    const data = await loadData(join(root, 'data'));
    const due = findDue(data, {
      today,
      keepOut,
      readGuide: (extractor) => readGuide(root, extractor),
    });
    return { exitCode: 0, output: json ? JSON.stringify(due, null, 2) : formatDue(due, { all }) };
  } catch (error) {
    return { exitCode: 2, error: (error as Error).message };
  }
}

function readOptions(args: string[]) {
  const fail = (message: string, cause?: unknown): never => {
    throw new Error(`${message}\n${usage}`, { cause });
  };
  const options = {
    all: { type: 'boolean' },
    json: { type: 'boolean' },
    today: { type: 'string' },
  } as const;
  try {
    const {
      all = false,
      json = false,
      today = new Date().toISOString().slice(0, 10),
    } = parseArgs({ args, options }).values;
    if (!date.safeParse(today).success) fail(`--today: "${today}" is not a date (YYYY-MM-DD)`);
    return { all, json, today };
  } catch (error) {
    return fail((error as Error).message.replace(`\n${usage}`, ''), error);
  }
}
