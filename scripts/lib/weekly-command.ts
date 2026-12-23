import { appendFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readFolder } from '../../src/data/load.ts';
import { date } from '../../src/data/schema.ts';
import {
  keepIssue,
  lastIssue,
  readIssues,
  readProject,
  type Issue,
  type Project,
  type Tracker,
} from './issue.ts';
import { composeWeekly, type Results } from './weekly.ts';
import { readState, writeState } from './weekly-state.ts';

export interface CommandResult {
  /** 1 when a command or GitHub failed, 2 when this one could not run. */
  exitCode: 0 | 1 | 2;
  output?: string;
  error?: string;
}

const usage = 'Usage: npm run weekly -- <folder with due.json, links.json and releases.json>';

/** The results of the commands, and the list that each of them always has. */
const parts = { due: 'figures', links: 'results', releases: 'files' } as const;

/**
 * Joins the results of the three weekly commands. On GitHub it writes the summary of the run and
 * keeps the issue, and it prints nothing that comes from data/ or from the web, because GitHub
 * takes some printed lines for orders. Elsewhere it prints the text.
 */
export async function runWeekly(
  args: string[],
  folder: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CommandResult> {
  try {
    const { results: resultsFolder, today } = readOptions(args);
    // A damaged file stops the other commands. Their absence alone would not say where to look.
    const { files, problems: damaged } = await readFolder(folder);
    const unreadable = damaged.map(({ file }) => `data/${file}`);
    const results = await readResults(resultsFolder);
    const problems = [
      ...unreadable.map((path) => `${path} is not valid JSON.`),
      ...Object.keys(parts)
        .filter((part) => !Object.hasOwn(results, part))
        .map((part) => `There is no usable ${part}.json, so its command did not finish.`),
    ];

    const tracker = trackerIn(env);
    const fail = (error: unknown) => void problems.push((error as Error).message);
    let project: Project | undefined;
    let issues: Issue[] | undefined;
    if (tracker)
      try {
        project = await readProject(tracker);
        const isMain = env['GITHUB_REF'] === `refs/heads/${project.mainBranch}`;
        if (project.hasIssues && isMain) issues = await readIssues(tracker);
      } catch (error) {
        fail(error);
      }

    const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: name, GITHUB_RUN_ID: run } = env;
    const address = server && name ? `${server}/${name}` : undefined;
    const { text, state, needsPerson } = composeWeekly(results, {
      today,
      files,
      unreadable,
      previous: issues && readState(lastIssue(issues)?.body ?? ''),
      project: address,
      run: address && run ? `${address}/actions/runs/${run}` : undefined,
      pushedOn: project?.pushedOn,
    });

    const summary = env['GITHUB_STEP_SUMMARY'];
    // The summary comes first, so that it is there when GitHub refuses the issue.
    if (summary) await appendFile(summary, text);
    let done = 'The issue was left alone.';
    if (tracker && issues)
      try {
        done = await keepIssue(tracker, issues, {
          body: `${text}\n${writeState(state)}`,
          needsPerson,
        });
      } catch (error) {
        fail(error);
      }
    else if (project && !project.hasIssues) done = 'Issues are switched off for this project.';
    return {
      exitCode: problems.length ? 1 : 0,
      output: summary ? `Wrote the summary. ${done}` : text,
      ...(problems.length && { error: problems.join('\n') }),
    };
  } catch (error) {
    return { exitCode: 2, error: (error as Error).message };
  }
}

function readOptions(args: string[]) {
  const fail = (message: string): never => {
    throw new Error(`${message}\n${usage}`);
  };
  let parsed;
  try {
    parsed = parseArgs({ args, allowPositionals: true, options: { today: { type: 'string' } } });
  } catch (error) {
    return fail((error as Error).message);
  }
  const { today = new Date().toISOString().slice(0, 10) } = parsed.values;
  const [results = '', ...others] = parsed.positionals;
  if (!results || others.length) return fail('Name one folder.');
  if (!date.safeParse(today).success) return fail(`--today: "${today}" is not a date (YYYY-MM-DD)`);
  return { results, today };
}

function trackerIn(env: NodeJS.ProcessEnv): Tracker | undefined {
  const { GITHUB_API_URL: api, GITHUB_REPOSITORY: repository, GITHUB_TOKEN: token } = env;
  return api && repository && token ? { api, repository, token } : undefined;
}

/** Leaves out what a command that crashed or had no connection left behind. */
async function readResults(folder: string): Promise<Results> {
  const results: Record<string, unknown> = {};
  for (const [part, list] of Object.entries(parts))
    try {
      const result = JSON.parse(await readFile(join(folder, `${part}.json`), 'utf8')) as Record<
        string,
        unknown
      >;
      if (Array.isArray(result[list]) && result['connected'] !== false) results[part] = result;
    } catch (error) {
      if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT')
        throw error;
    }
  return results;
}
